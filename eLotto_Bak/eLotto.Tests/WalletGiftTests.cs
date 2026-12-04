using System.Security.Claims;
using eLotto.Controllers.api;
using eLotto.Core.Data;
using eLotto.Core.Models;
using eLotto.Core.Repository;
using eLotto.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

internal static class WalletGiftTests
{
    public static async Task ValidateAsync()
    {
        var repository = new RecordingRepository();
        var service = new WalletGiftService(repository);
        foreach (var amount in new[] { 0m, -1m, 1.001m, 10000000000000000m })
            await ThrowsAsync<ArgumentException>(() => service.AssignAsync(1, 2, amount, "Prueba", Guid.NewGuid(), default));
        foreach (var reason in new[] { null, "   ", new string('x', 451) })
            await ThrowsAsync<ArgumentException>(() => service.AssignAsync(1, 2, 10m, reason, Guid.NewGuid(), default));
        await ThrowsAsync<ArgumentException>(() => service.AssignAsync(1, 2, 10m, "Prueba", Guid.Empty, default));
        Require(repository.Calls == 0, "Los datos inválidos no deben llegar a persistencia.");

        var controller = new AdminUsersController(null)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };
        var request = new AssignWalletGiftRequest(25.50m, "  Atención al cliente  ", Guid.NewGuid());
        Require(await controller.AssignGift(1, request, service, default) is UnauthorizedResult,
            "Se requiere un administrador identificado por JWT.");
        controller.HttpContext.User = new ClaimsPrincipal(new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.NameIdentifier, "42") }, "Test"));
        Require(await controller.AssignGift(1, request, service, default) is OkObjectResult, "La solicitud válida debe completarse.");
        Require(repository.AdminId == 42 && repository.Description == "Saldo de regalo: Atención al cliente",
            "El autor debe salir del JWT y el motivo debe normalizarse.");
        var authorization = (AuthorizeAttribute)Attribute.GetCustomAttribute(typeof(AdminUsersController), typeof(AuthorizeAttribute));
        Require(authorization?.Roles == "Admin", "La operación debe estar restringida a Admin.");
    }

    public static async Task PersistAsync()
    {
        // Solo se crea y elimina esta base aislada; nunca se usa configuración del producto.
        var databaseName = $"eLottoGiftTests_{Guid.NewGuid():N}";
        var options = new DbContextOptionsBuilder<eLottoContext>().UseSqlServer(
            $"Server=(localdb)\\MSSQLLocalDB;Database={databaseName};Integrated Security=True;TrustServerCertificate=True;Connect Timeout=15").Options;
        await using var setup = new eLottoContext(options);
        try
        {
            await setup.Database.EnsureCreatedAsync();
            var recipient = new Users { User = "gift-recipient", Name = "Destinatario", WhatsApp = "+526620000001" };
            var admin = new Users { User = "gift-admin", Name = "Administrador", WhatsApp = "+526620000002" };
            setup.Users.AddRange(recipient, admin);
            await setup.SaveChangesAsync();
            var requestId = Guid.NewGuid();
            async Task<WalletGiftResult> AssignAsync(Guid reference, decimal amount = 25.50m)
            {
                await using var context = new eLottoContext(options);
                return await new WalletGiftService(new WalletGiftRepository(context))
                    .AssignAsync(recipient.Id, admin.Id, amount, "Prueba", reference, default);
            }
            var first = await AssignAsync(requestId);
            var retried = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => AssignAsync(requestId)));
            Require(retried.All(item => item.TransactionId == first.TransactionId), "Los reintentos deben devolver el mismo movimiento.");
            await ThrowsAsync<InvalidOperationException>(() => AssignAsync(requestId, 99m));
            await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => AssignAsync(Guid.NewGuid(), 1m)));
            await using var verify = new eLottoContext(options);
            Require(await verify.UserWallets.Where(item => item.UserId == recipient.Id).Select(item => item.Balance).SingleAsync() == 29.50m,
                "Los créditos concurrentes deben conservar el saldo sin duplicar reintentos.");
            var gift = await verify.WalletTransactions.SingleAsync(item => item.Id == first.TransactionId);
            Require(gift.AssignedByUserId == admin.Id && gift.UserId == recipient.Id && gift.GiftRequestId == requestId &&
                gift.Type == WalletTransactionType.Gift && gift.Status == WalletTransactionStatus.Completed &&
                gift.CreatedAt == gift.CompletedAt && gift.CreatedAt != default && gift.SorteoId == null,
                "El movimiento debe registrar destinatario, autor, fecha y referencia sin asociarse a un depósito Stripe.");
            Require(await verify.WalletTransactions.CountAsync() == 5, "Debe existir un solo movimiento por solicitud.");
            Require(!await verify.ReferralDepositRewards.AnyAsync() && !await verify.SorteosRascaditos.AnyAsync(),
                "El regalo no debe generar incentivos por depósito.");
            verify.WalletTransactions.Add(new WalletTransaction
            {
                UserId = recipient.Id, WalletId = gift.WalletId, Amount = 1m,
                Type = WalletTransactionType.Gift, Status = WalletTransactionStatus.Completed,
                CreatedAt = ApplicationClock.Now, CompletedAt = ApplicationClock.Now
            });
            await ThrowsAsync<DbUpdateException>(() => verify.SaveChangesAsync());
        }
        finally
        {
            await setup.Database.EnsureDeletedAsync();
        }
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private static async Task ThrowsAsync<T>(Func<Task> action) where T : Exception
    {
        try { await action(); }
        catch (T) { return; }
        throw new InvalidOperationException($"Se esperaba {typeof(T).Name}.");
    }

    private sealed class RecordingRepository : IWalletGiftRepository
    {
        public int Calls { get; private set; }
        public int AdminId { get; private set; }
        public string Description { get; private set; }
        public Task<WalletTransaction> AssignAsync(int userId, int assignedByUserId, decimal amount,
            string description, Guid requestId, CancellationToken cancellationToken)
        {
            Calls++;
            AdminId = assignedByUserId;
            Description = description;
            return Task.FromResult(new WalletTransaction { Id = 1, Amount = amount, CreatedAt = ApplicationClock.Now });
        }
    }
}
