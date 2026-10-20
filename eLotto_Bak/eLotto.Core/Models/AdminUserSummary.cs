namespace eLotto.Core.Models;

public sealed record AdminUserSummary(int Id, string User, string Name, string WhatsApp, bool IsActive);

public enum AdminUserUpdateResult
{
    Updated,
    NotFound,
    DuplicateWhatsApp
}
