using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Jadded.Api.Base;
using Jadded.Api.Http;
using Jadded.Application.Features.Categories;

namespace Jadded.Api.Controllers;

[Route("api/categories")]
public sealed class CategoriesController : AppControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<List<CategoryTreeDto>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListTree(CancellationToken ct) =>
        NewResult(await Mediator.Send(new ListCategoriesTreeRequest(), ct));
}
