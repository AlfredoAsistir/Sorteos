using eLotto.Core.Repository;

namespace eLotto.Core.Services;

public sealed record WalletGiftResult(int TransactionId, decimal Amount, DateTime AssignedAt);

public interface IWalletGiftService
{
    Task<WalletGiftResult> AssignAsync(int userId, int assignedByUserId, decimal amount,
        string reason, Guid requestId, CancellationToken cancellationToken);
}

public sealed class WalletGiftService(IWalletGiftRepository repository) : IWalletGiftService
{
    public async Task<WalletGiftResult> AssignAsync(int userId, int assignedByUserId, decimal amount,
        string reason, Guid requestId, CancellationToken cancellationToken)
    {
        if (userId <= 0 || assignedByUserId <= 0 || requestId == Guid.Empty)
            throw new ArgumentException("La referencia de la asignación no es válida.");
        if (amount <= 0 || amount > 9999999999999999.99m || decimal.Round(amount, 2) != amount)
            throw new ArgumentException("Ingresa un importe positivo con hasta dos decimales.");
        reason = reason?.Trim();
        if (string.IsNullOrWhiteSpace(reason) || reason.Length > 450)
            throw new ArgumentException("Ingresa un motivo de hasta 450 caracteres.");
        var gift = await repository.AssignAsync(userId, assignedByUserId, amount,
            $"Saldo de regalo: {reason}", requestId, cancellationToken);
        return new WalletGiftResult(gift.Id, gift.Amount, gift.CreatedAt);
    }
}
