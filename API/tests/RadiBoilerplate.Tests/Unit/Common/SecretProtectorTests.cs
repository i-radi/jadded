using Microsoft.Extensions.Options;
using RadiBoilerplate.Infrastructure.Security;

namespace RadiBoilerplate.Tests.Unit.Common;

public sealed class SecretProtectorTests
{
    [Fact]
    public void ProtectAndUnprotect_RoundTripsPlaintext()
    {
        var key = Convert.ToBase64String(Enumerable.Range(1, 32).Select(i => (byte)i).ToArray());
        var protector = new AesGcmSecretProtector(Options.Create(new SecretsOptions { EncryptionKey = key }));

        var cipher = protector.Protect("super-secret-api-key");

        Assert.StartsWith("enc1:", cipher, StringComparison.Ordinal);
        Assert.NotEqual("super-secret-api-key", cipher);
        Assert.Equal("super-secret-api-key", protector.Unprotect(cipher));
    }
}
