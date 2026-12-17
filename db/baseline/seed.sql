-- Initial reference seed data for RadiBoilerplate

INSERT INTO public.app_settings (key, value_json)
VALUES
    ('featureFlags', '{"newTableView": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.products (
    id, sku, name, description, category, price, currency, rating, review_count, in_stock, badge
)
VALUES
    ('11111111-1111-1111-1111-111111111101', 'EL-4K-MON', 'UltraSharp 27" 4K USB-C Display', 'Color-accurate IPS panel with 90W power delivery and ultra-thin bezels for focused engineering.', 'Electronics', 549.00, 'USD', 4.90, 214, true, 'Best Seller'),
    ('11111111-1111-1111-1111-111111111102', 'WS-MECH-75', 'Tactile 75% Mechanical Keyboard', 'Hot-swappable aluminum frame keyboard with wireless multi-device switching and quiet tactile switches.', 'Workspace', 169.00, 'USD', 4.80, 142, true, 'New'),
    ('11111111-1111-1111-1111-111111111103', 'AU-ANC-PRO', 'Studio ANC Wireless Headphones', 'Adaptive active noise cancellation with 40-hour battery life and crystal-clear beamforming mics.', 'Audio', 299.00, 'USD', 4.70, 318, true, NULL),
    ('11111111-1111-1111-1111-111111111104', 'AC-HUB-11', 'Thunderbolt 4 Pro Dock', 'Single-cable desktop docking with dual 4K display output, 2.5Gb Ethernet, and SD UHS-II reader.', 'Accessories', 219.00, 'USD', 4.60, 89, true, NULL),
    ('11111111-1111-1111-1111-111111111105', 'WS-DESK-MAT', 'Merino Wool & Leather Desk Mat', 'Structured workspace mat designed to organize peripherals and soften typing acoustics.', 'Workspace', 79.00, 'USD', 4.80, 64, true, NULL),
    ('11111111-1111-1111-1111-111111111106', 'AU-MIC-USB', 'Broadcast Dynamic USB-C Microphone', 'Zero-latency monitoring and warm vocal clarity built for standups, demos, and podcasts.', 'Audio', 189.00, 'USD', 4.90, 112, false, 'Restocking'),
    ('11111111-1111-1111-1111-111111111107', 'EL-CAM-4K', 'HDR Studio Webcam 4K', 'Large Sony STARVIS sensor webcam with dual-pixel autofocus and privacy shutter for remote teams.', 'Electronics', 199.00, 'USD', 4.70, 95, true, NULL),
    ('11111111-1111-1111-1111-111111111108', 'WS-ARM-PRO', 'Pneumatic Dual Monitor Arm', 'Smooth gas-spring articulating arm supporting up to two 32-inch displays with integrated cable routing.', 'Workspace', 149.00, 'USD', 4.60, 73, true, NULL),
    ('11111111-1111-1111-1111-111111111109', 'AC-MSE-ERG', 'Precision Wireless Vertical Mouse', 'Ergonomic 57-degree wrist angle with MagSpeed scroll wheel and 4000 DPI darkfield tracking.', 'Accessories', 99.00, 'USD', 4.50, 158, true, NULL),
    ('11111111-1111-1111-1111-111111111110', 'AU-SPK-DESK', 'Compact Reference Studio Monitors', 'Balanced near-field desktop speakers with USB-C DAC input and acoustic room calibration switch.', 'Audio', 349.00, 'USD', 4.80, 54, true, 'Top Rated'),
    ('11111111-1111-1111-1111-111111111111', 'EL-LIGHT-BAR', 'Asymmetric Monitor Light Bar', 'Zero-glare desk illumination with wireless rotary dimmer and adjustable color temperature.', 'Electronics', 109.00, 'USD', 4.90, 287, true, NULL),
    ('11111111-1111-1111-1111-111111111112', 'AC-GAN-140', '140W GaN 4-Port Travel Charger', 'Compact USB-C PD 3.1 desktop and travel charger capable of powering two laptops simultaneously.', 'Accessories', 89.00, 'USD', 4.70, 176, false, 'Restocking'),
    ('11111111-1111-1111-1111-111111111113', 'WS-STAND-AL', 'CNC Aluminum Laptop Riser', 'Elevated airflow stand elevating laptops to eye level with non-slip silicone contact pads.', 'Workspace', 59.00, 'USD', 4.60, 121, true, NULL),
    ('11111111-1111-1111-1111-111111111114', 'EL-SSD-2TB', 'NVMe Rugged Portable SSD 2TB', '2000 MB/s USB 3.2 Gen 2x2 external solid-state drive with IP65 dust and water resistance.', 'Electronics', 229.00, 'USD', 4.80, 203, true, NULL)
ON CONFLICT (id) DO NOTHING;
