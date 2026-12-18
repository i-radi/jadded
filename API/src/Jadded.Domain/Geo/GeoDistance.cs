namespace Jadded.Domain.Geo;

public static class GeoDistance
{
    private const double EarthRadiusKm = 6371.0;

    public static double HaversineKm(double lat1, double lon1, double lat2, double lon2)
    {
        if (lat1 == lat2 && lon1 == lon2)
        {
            return 0.0;
        }

        var dLat = DegreesToRadians(lat2 - lat1);
        var dLon = DegreesToRadians(lon2 - lon1);
        var rLat1 = DegreesToRadians(lat1);
        var rLat2 = DegreesToRadians(lat2);

        var sinLat = Math.Sin(dLat / 2.0);
        var sinLon = Math.Sin(dLon / 2.0);
        var a = (sinLat * sinLat) + (Math.Cos(rLat1) * Math.Cos(rLat2) * sinLon * sinLon);
        var c = 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(Math.Max(0.0, 1.0 - a)));
        return EarthRadiusKm * c;
    }

    public static (double MinLat, double MaxLat, double MinLon, double MaxLon) BoundingBox(
        double lat,
        double lon,
        double radiusKm)
    {
        var clampedRadius = Math.Max(0.0, radiusKm);
        var latDelta = RadiansToDegrees(clampedRadius / EarthRadiusKm);
        var cosLat = Math.Max(0.01, Math.Cos(DegreesToRadians(lat)));
        var lonDelta = RadiansToDegrees(clampedRadius / (EarthRadiusKm * cosLat));

        return (
            Math.Max(-90.0, lat - latDelta),
            Math.Min(90.0, lat + latDelta),
            Math.Max(-180.0, lon - lonDelta),
            Math.Min(180.0, lon + lonDelta));
    }

    private static double DegreesToRadians(double degrees) => degrees * (Math.PI / 180.0);
    private static double RadiansToDegrees(double radians) => radians * (180.0 / Math.PI);
}
