using System.Data;
using eLotto.Core.Data;
using eLotto.Core.Models;
using eLotto.Core.Services;
using Microsoft.EntityFrameworkCore;

namespace eLotto.Core.Repository;

public interface IWalletGiftRepository
{
    Task<WalletTransaction> AssignAsync(int userId, int assignedByUserId, decimal amount,
        string description, Guid requestId, CancellationToken cancellationToken);
}

public sealed class WalletGiftRepository(eLottoContext context) : IWalletGiftRepository
{
    public async Task<WalletTransaction> AssignAsync(int userId, int assignedByUserId, decimal amount,
        string description, Guid requestId, CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(
            IsolationLevel.Serializable, cancellationToken);

        // Serializa las asignaciones al destinatario, incluida la creación de su cartera.
        var recipient = await context.Users
            .FromSqlInterpolated($"SELECT * FROM [Users] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {userId}")
            .SingleOrDefaultAsync(cancellationToken);
        if (recipient == null) throw new KeyNotFoundException("El usuario no existe.");
        if (!await context.Users.AnyAsync(user => user.Id == assignedByUserId, cancellationToken))
            throw new UnauthorizedAccessException();

        var existing = await context.WalletTransactions
            .SingleOrDefaultAsync(item => item.GiftRequestId == requestId, cancellationToken);
        if (existing != null)
        {
            if (existing.UserId != userId || existing.AssignedByUserId != assignedByUserId ||
                existing.Amount != amount || existing.Description != description ||
                existing.Type != WalletTransactionType.Gift || existing.Status != WalletTransactionStatus.Completed)
                throw new InvalidOperationException("La referencia ya pertenece a otra asignación.");
            await transaction.CommitAsync(cancellationToken);
            return existing;
        }

        var wallet = await context.UserWallets
            .FromSqlInterpolated($"SELECT * FROM [UserWallets] WITH (UPDLOCK, HOLDLOCK) WHERE [UserId] = {userId}")
            .SingleOrDefaultAsync(cancellationToken);
        var now = ApplicationClock.Now;
        if (wallet == null)
        {
            wallet = new UserWallet { UserId = userId, CreatedAt = now };
            context.UserWallets.Add(wallet);
        }
        if (wallet.Balance > 9999999999999999.99m - amount)
            throw new InvalidOperationException("El saldo resultante supera la capacidad de la cartera.");
        wallet.Balance += amount;
        wallet.UpdatedAt = now;
        var gift = new WalletTransaction
        {
            UserId = userId, Wallet = wallet, Amount = amount,
            Type = WalletTransactionType.Gift, Status = WalletTransactionStatus.Completed,
            Description = description, AssignedByUserId = assignedByUserId,
            GiftRequestId = requestId, CreatedAt = now, CompletedAt = now
        };
        context.WalletTransactions.Add(gift);
        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return gift;
    }
}
