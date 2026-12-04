using eLotto.Core.Repository;
using eLotto.Core.Services;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace eLotto.Controllers.api;

[Authorize(Roles = "Admin")]
[ApiController]
[Route("[controller]")]
public sealed class AdminUsersController : ControllerBase
{
    private readonly IUserRepository _repository;

    public AdminUsersController(IUserRepository repository) => _repository = repository;

    [HttpGet]
    public async Task<IActionResult> GetPage(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string search = null)
    {
        if (page < 1 || pageSize is not (20 or 50 or 100) ||
            page > (int.MaxValue / pageSize) || search?.Length > 150)
            return BadRequest();

        var (data, totalRecords) = await _repository.GetAdminPageAsync(page, pageSize, search);
        return Ok(new { data, totalRecords, page, pageSize });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var user = await _repository.GetAdminUserAsync(id);
        return user == null ? NotFound() : Ok(user);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateAdminUserRequest request)
    {
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 150)
            return BadRequest(new { message = "Ingresa un nombre de hasta 150 caracteres." });

        var whatsApp = request.WhatsApp?.Trim();
        if (string.IsNullOrEmpty(whatsApp) || whatsApp.Length > 15 ||
            whatsApp[0] != '+' || whatsApp.Length < 11 ||
            !whatsApp.Skip(1).All(char.IsAsciiDigit))
            return BadRequest(new { message = "Ingresa un WhatsApp con código de país y entre 10 y 14 dígitos." });

        var result = await _repository.UpdateAdminUserAsync(id, name, whatsApp, request.Confirm);
        return result switch
        {
            Core.Models.AdminUserUpdateResult.NotFound => NotFound(),
            Core.Models.AdminUserUpdateResult.DuplicateWhatsApp => Conflict(new { message = "El WhatsApp ya pertenece a otro usuario." }),
            _ => NoContent()
        };
    }

    [HttpPost("{id:int}/wallet-gifts")]
    public async Task<IActionResult> AssignGift(int id, [FromBody] AssignWalletGiftRequest request,
        [FromServices] IWalletGiftService service, CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var adminId) || adminId <= 0)
            return Unauthorized();
        try
        {
            return Ok(await service.AssignAsync(id, adminId, request.Amount, request.Reason,
                request.RequestId, cancellationToken));
        }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (KeyNotFoundException) { return NotFound(); }
        catch (UnauthorizedAccessException) { return Unauthorized(); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }
}

public sealed record UpdateAdminUserRequest(string Name, string WhatsApp, bool Confirm);
public sealed record AssignWalletGiftRequest(decimal Amount, string Reason, Guid RequestId);
