using System.Security.Cryptography;
using Microsoft.Extensions.Options;
using RadiBoilerplate.Application.Common.Interfaces;

namespace RadiBoilerplate.Infrastructure.Security;

public sealed class SecretsOptions
{
    public const string SectionName = "Secrets";
    public string EncryptionKey { get; set; } = string.Empty;

    public static bool IsValidKey(string? key)
    {
        if (string.IsNullOrWhiteSpace(key))
        {
            return false;
        }

        Span<byte> buffer = stackalloc byte[64];
        return Convert.TryFromBase64String(key, buffer, out var written) && written == 32;
    }
}

public sealed class AesGcmSecretProtector(IOptions<SecretsOptions> options) : ISecretProtector
{
    private const string Prefix = "enc1:";
    private const int NonceSize = 12;
    private const int TagSize = 16;

    public string Protect(string plaintext)
    {
        ArgumentNullException.ThrowIfNull(plaintext);
        var bytes = System.Text.Encoding.UTF8.GetBytes(plaintext);
        var nonce = RandomNumberGenerator.GetBytes(NonceSize);
        var cipher = new byte[bytes.Length];
        var tag = new byte[TagSize];

        using var aes = new AesGcm(Key(), TagSize);
        aes.Encrypt(nonce, bytes, cipher, tag);

        var payload = new byte[NonceSize + TagSize + bytes.Length];
        nonce.CopyTo(payload, 0);
        tag.CopyTo(payload, NonceSize);
        cipher.CopyTo(payload, NonceSize + TagSize);

        return Prefix + Convert.ToBase64String(payload);
    }

    public string Unprotect(string protectedText)
    {
        ArgumentNullException.ThrowIfNull(protectedText);
        if (!protectedText.StartsWith(Prefix, StringComparison.Ordinal))
        {
            return protectedText;
        }

        var payload = Convert.FromBase64String(protectedText[Prefix.Length..]);
        if (payload.Length < NonceSize + TagSize)
        {
            throw new CryptographicException("Stored secret is corrupt.");
        }

        var nonce = payload.AsSpan(0, NonceSize);
        var tag = payload.AsSpan(NonceSize, TagSize);
        var cipher = payload.AsSpan(NonceSize + TagSize);
        var plain = new byte[cipher.Length];

        using var aes = new AesGcm(Key(), TagSize);
        aes.Decrypt(nonce, cipher, tag, plain);

        return System.Text.Encoding.UTF8.GetString(plain);
    }

    private byte[] Key()
    {
        var key = options.Value.EncryptionKey;
        if (!SecretsOptions.IsValidKey(key))
        {
            throw new InvalidOperationException("Secrets:EncryptionKey must be set to 32 base64 bytes (openssl rand -base64 32).");
        }

        return Convert.FromBase64String(key);
    }
}
