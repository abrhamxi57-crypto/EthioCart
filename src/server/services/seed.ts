import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  roles,
  users,
  categories,
  products,
  productImages,
  productVariants,
  productAttributes,
  product3dAssets,
  product3dModelVersions,
  product3dHotspots,
  inventory,
  reconstructionJobs,
  reconstructionInputs,
  reconstructionOutputs,
  coupons,
  reviews,
  auditLogs,
} from '../../db/schema.ts';

let seedPromise: Promise<void> | null = null;

export function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed() {
  const existingCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products);

  if ((existingCount[0]?.count ?? 0) > 0) {
    return;
  }

  // 1. Seed Roles
  await db
    .insert(roles)
    .values([
      { name: 'CUSTOMER', description: 'Standard storefront customer' },
      { name: 'ADMIN', description: 'Full platform administrator' },
      { name: 'MODEL_OPERATOR', description: '3D reconstruction & asset operator' },
    ])
    .onConflictDoNothing();

  const roleRows = await db.select().from(roles);
  const adminRoleId = roleRows.find((r) => r.name === 'ADMIN')!.id;
  const customerRoleId = roleRows.find((r) => r.name === 'CUSTOMER')!.id;

  // 2. Seed Reviewer & System Operator Accounts
  const seedReviewer = await db
    .insert(users)
    .values({
      uid: 'seed-customer-selam-bekele',
      email: 'selam.bekele@ethiocart.example',
      fullName: 'Selamawit Bekele',
      phone: '+251 91 120 4488',
      roleId: customerRoleId,
    })
    .onConflictDoNothing()
    .returning();

  const seedOperator = await db
    .insert(users)
    .values({
      uid: 'seed-operator-dawit-tesfaye',
      email: 'dawit.tesfaye@ethiocart.studio',
      fullName: 'Dawit Tesfaye',
      phone: '+251 91 188 7731',
      roleId: adminRoleId,
    })
    .onConflictDoNothing()
    .returning();

  const reviewerId =
    seedReviewer[0]?.id ??
    (await db.select().from(users).where(eq(users.uid, 'seed-customer-selam-bekele')).limit(1))[0].id;
  const operatorId =
    seedOperator[0]?.id ??
    (await db.select().from(users).where(eq(users.uid, 'seed-operator-dawit-tesfaye')).limit(1))[0].id;

  // 3. Seed Ethiopian Storefront Categories
  const categoryData = [
    {
      name: 'Traditional Clothing',
      slug: 'traditional-clothing',
      description: 'Handwoven Shemma cotton Habesha Kemis, Netela, and ceremonial Men’s Kuta with 3D model try-on.',
      sortOrder: 1,
    },
    {
      name: 'Coffee & Ceremony',
      slug: 'coffee-ceremony',
      description: 'Burnished black clay Jebena pots, carved Rekebot trays, porcelain Cini cups, and brass incense burners.',
      sortOrder: 2,
    },
    {
      name: 'Woven & Artisan Home',
      slug: 'woven-homeware',
      description: 'Hand-coiled Harari and Tigray Mesob serving baskets woven from natural grass.',
      sortOrder: 3,
    },
    {
      name: 'Musical Instruments',
      slug: 'musical-instruments',
      description: 'Hand-carved Wanza wood Kebero ceremonial drums and heritage acoustic instruments.',
      sortOrder: 4,
    },
  ];

  await db.insert(categories).values(categoryData).onConflictDoNothing();
  const catRows = await db.select().from(categories);
  const catBySlug = Object.fromEntries(catRows.map((c) => [c.slug, c.id]));

  // 4. Seed Ethiopian Traditional Clothes & Equipment (prices stored in santim = ETB * 100)
  const catalogSeed = [
    {
      categorySlug: 'traditional-clothing',
      name: 'Royal Shemma Habesha Kemis',
      slug: 'royal-shemma-habesha-kemis',
      skuPrefix: 'EC-HKM',
      brand: 'Shiro Meda Weavers',
      shortDescription:
        'Handwoven ivory Shemma cotton Habesha Kemis with geometric Tibeb border and matching Netela shawl. Interactive 3D mannequin try-on ready.',
      description:
        'Loomed by master weavers in Shiro Meda, Addis Ababa using breathable double-spun Ethiopian cotton and lustrous silk-blend Tibeb borders. Switch between classic long-sleeve with Netela, sleeveless modern cut, and regional Tibeb palettes directly on the 3D studio mannequin before ordering.',
      basePriceCents: 850000, // 8,500 ETB
      dimensionsJson: { widthMm: 520, heightMm: 1420, depthMm: 120, weightGrams: 780 },
      materialsSummary: 'Handwoven Shemma Cotton, Silk-Blend Tibeb Embroidery',
      modelKey: 'habesha_kemis',
      isFeatured: true,
      primaryImage: '/images/ethiocart/habesha_kemis.jpg',
      variants: [
        {
          sku: 'EC-HKM-EMR-STD',
          name: 'Emerald & Gold Tibeb / Classic Kemis + Netela',
          colorName: 'Emerald & Gold',
          colorHex: '#1F4E46',
          material: 'Double-Spun Shemma Cotton',
          size: 'Medium (With Netela)',
          priceCents: 850000,
          stock: 16,
          isDefault: true,
          configJson: {
            primaryHex: '#F6F3EC',
            accentHex: '#1F4E46',
            trimHex: '#C89D3C',
            garmentStyle: 'kemis_netela',
            hasShawl: true,
            metalness: 0.04,
            roughness: 0.84,
            scale: 1.0,
            trimLabel: 'Emerald & Gold Tibeb',
          },
        },
        {
          sku: 'EC-HKM-CRM-CER',
          name: 'Aksum Crimson Tibeb / Ceremonial Gown',
          colorName: 'Aksum Crimson',
          colorHex: '#8E2424',
          material: 'Fine Gauze Shemma + Gold Thread',
          size: 'Large (With Netela)',
          priceCents: 940000,
          stock: 10,
          isDefault: false,
          configJson: {
            primaryHex: '#FAF7F0',
            accentHex: '#8E2424',
            trimHex: '#D4A843',
            garmentStyle: 'kemis_ceremonial',
            hasShawl: true,
            metalness: 0.06,
            roughness: 0.8,
            scale: 1.0,
            trimLabel: 'Aksum Crimson & Gold Tibeb',
          },
        },
        {
          sku: 'EC-HKM-IND-MOD',
          name: 'Adwa Indigo & Silver / Sleeveless Cut',
          colorName: 'Adwa Indigo',
          colorHex: '#1F3A5F',
          material: 'Lightweight Cotton Gauze',
          size: 'Small (Sleeveless)',
          priceCents: 790000,
          stock: 12,
          isDefault: false,
          configJson: {
            primaryHex: '#F2EFE6',
            accentHex: '#1F3A5F',
            trimHex: '#C8CED4',
            garmentStyle: 'kemis_modern',
            hasShawl: false,
            metalness: 0.04,
            roughness: 0.86,
            scale: 1.0,
            trimLabel: 'Indigo & Silver Tibeb',
          },
        },
      ],
      attributes: [
        { k: 'Origin', v: 'Shiro Meda Guild, Addis Ababa' },
        { k: 'Weave', v: '100% Hand-Spun Ethiopian Shemma Cotton' },
        { k: '3D Try-On', v: 'Live Silhouette, Shawl & Tibeb Switcher' },
        { k: 'Care', v: 'Cold Hand Wash · Line Dry in Shade' },
      ],
      hotspots: [
        {
          label: 'Draped Netela Shawl',
          componentCategory: 'Shawl Layer',
          description:
            'Hand-loomed translucent cotton wrap worn diagonally across the shoulder; toggle on or off inside the 3D Try-On bar.',
          materialSpec: 'Fine Hand-Spun Cotton Gauze',
          measurementLabel: '220 cm × 90 cm',
          pos: [0.22, 0.36, 0.24],
          cam: [1.3, 0.65, 2.3],
        },
        {
          label: 'Geometric Tibeb Chest & Hem Band',
          componentCategory: 'Embroidery',
          description:
            'Handwoven diamond and cross motif woven directly into the cotton warp using lustrous dyed threads.',
          materialSpec: 'Silk-Blend Geometric Tibeb',
          measurementLabel: '14 cm Band Width',
          pos: [0, -0.78, 0.45],
          cam: [0.8, -0.4, 2.2],
        },
        {
          label: 'Tailored Waist Sash',
          componentCategory: 'Fit & Silhouette',
          description:
            'Contoured woven belt anchoring the pleated floor-length skirt to the fitted bodice.',
          materialSpec: 'Reinforced Cotton + Tibeb Trim',
          measurementLabel: 'Adjustable Wrap',
          pos: [0, 0.2, 0.19],
          cam: [-0.9, 0.4, 2.1],
        },
      ],
      defaultCamera: { pos: [0.35, 0.35, 3.15], target: [0, 0.02, 0] },
      polyCounts: [48200, 18400, 6200],
      fileSizeBytes: 2450000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: "Men's Ceremonial Tunic & Kuta Set",
      slug: 'ethiopian-mens-kuta-tunic',
      skuPrefix: 'EC-MKT',
      brand: 'Addis Heritage Tailors',
      shortDescription:
        'Crisp white handwoven Ethiopian tunic and tailored trousers paired with a draped Kuta shawl or optional Bernos wool cloak.',
      description:
        'Tailored from breathable Ethiopian cotton with a signature vertical chest Tibeb placket and matching cuff borders. Preview the full tunic with the Kuta shoulder sash or add the traditional highland Bernos cloak directly on the 3D mannequin.',
      basePriceCents: 680000, // 6,800 ETB
      dimensionsJson: { widthMm: 540, heightMm: 1380, depthMm: 160, weightGrams: 920 },
      materialsSummary: 'Heavyweight Shemma Cotton, Woven Tibeb Placket, Optional Wool Bernos',
      modelKey: 'habesha_mens_kuta',
      isFeatured: true,
      primaryImage: '/images/ethiocart/habesha_mens_kuta.jpg',
      variants: [
        {
          sku: 'EC-MKT-EMR-STD',
          name: 'Ivory Shemma / Emerald & Gold Kuta',
          colorName: 'Ivory & Emerald',
          colorHex: '#1F4E46',
          material: 'Combed Shemma Cotton',
          size: 'Medium / Large',
          priceCents: 680000,
          stock: 19,
          isDefault: true,
          configJson: {
            primaryHex: '#F7F5EE',
            accentHex: '#1F4E46',
            trimHex: '#C89D3C',
            garmentStyle: 'kuta_tunic',
            hasShawl: true,
            metalness: 0.04,
            roughness: 0.84,
            scale: 1.0,
            trimLabel: 'Emerald Gold Tibeb',
          },
        },
        {
          sku: 'EC-MKT-BRN-CLK',
          name: 'Ceremonial Tunic + Highland Bernos Cloak',
          colorName: 'Obsidian Bernos',
          colorHex: '#222423',
          material: 'Shemma Cotton + Felted Highland Wool',
          size: 'Large',
          priceCents: 840000,
          stock: 8,
          isDefault: false,
          configJson: {
            primaryHex: '#F4F1E8',
            accentHex: '#8E2424',
            trimHex: '#D4A843',
            garmentStyle: 'bernos_cloak',
            hasShawl: false,
            metalness: 0.05,
            roughness: 0.86,
            scale: 1.0,
            trimLabel: 'Gold Braided Bernos',
          },
        },
        {
          sku: 'EC-MKT-SAF-MES',
          name: 'Warm Cream / Meskel Saffron Trim',
          colorName: 'Meskel Saffron',
          colorHex: '#B8731E',
          material: 'Artisan Cotton Twill',
          size: 'Standard',
          priceCents: 710000,
          stock: 14,
          isDefault: false,
          configJson: {
            primaryHex: '#FBF6E8',
            accentHex: '#B8731E',
            trimHex: '#1F4E46',
            garmentStyle: 'kuta_tunic',
            hasShawl: true,
            metalness: 0.04,
            roughness: 0.84,
            scale: 1.0,
            trimLabel: 'Saffron & Emerald Trim',
          },
        },
      ],
      attributes: [
        { k: 'Set Includes', v: 'Embroidered Tunic, Trousers & Kuta Wrap' },
        { k: 'Collar Style', v: 'Stand Mandarin Collar with Vertical Placket' },
        { k: '3D Try-On', v: 'Toggle Kuta Shawl & Highland Bernos Cloak' },
        { k: 'Craft Origin', v: 'Addis Ababa & Debre Berhan' },
      ],
      hotspots: [
        {
          label: 'Mandarin Tibeb Placket',
          componentCategory: 'Tailoring',
          description:
            'Hand-stitched collar band and vertical chest embroidery woven in traditional geometric patterns.',
          materialSpec: 'Loomed Silk-Cotton Thread',
          measurementLabel: '42 cm Placket Drop',
          pos: [0, 0.5, 0.18],
          cam: [0.6, 0.65, 2.0],
        },
        {
          label: 'Draped Kuta Shawl',
          componentCategory: 'Outer Layer',
          description:
            'Double-weight cotton Kuta draped across the chest and shoulder for holidays and weddings.',
          materialSpec: 'Two-Ply Ethiopian Cotton',
          measurementLabel: '240 cm × 110 cm',
          pos: [-0.24, 0.35, 0.2],
          cam: [-1.2, 0.6, 2.2],
        },
      ],
      defaultCamera: { pos: [0.4, 0.35, 3.15], target: [0, 0.05, 0] },
      polyCounts: [44500, 17100, 5900],
      fileSizeBytes: 2290000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: 'Rose-Gold & Olive Pleated Habesha Kemis',
      slug: 'rose-gold-pleated-habesha-kemis',
      skuPrefix: 'EC-RGP',
      brand: 'Shiro Meda Weavers',
      shortDescription:
        'Gathered-waist ivory Shemma cotton dress with rose-gold and olive metallic Tibeb hem bands and matching shoulder Netela.',
      description:
        'Handwoven from airy off-white Shemma cotton with a softly gathered empire waist, elbow-length cuffed sleeves, double horizontal rose-gold geometric Tibeb skirt bands, and a wide matching Netela shawl.',
      basePriceCents: 890000, // 8,900 ETB
      dimensionsJson: { widthMm: 520, heightMm: 1410, depthMm: 120, weightGrams: 760 },
      materialsSummary: 'Hand-Spun Shemma Cotton, Metallic Rose-Gold & Olive Tibeb',
      modelKey: 'habesha_kemis',
      isFeatured: true,
      primaryImage: '/images/ethiocart/rose_gold_habesha_kemis.jpg',
      variants: [
        {
          sku: 'EC-RGP-RGD-STD',
          name: 'Rose-Gold & Olive Tibeb / Gathered Pleats + Netela',
          colorName: 'Rose-Gold & Olive',
          colorHex: '#9F6B54',
          material: 'Fine Shemma Cotton',
          size: 'Medium (With Netela)',
          priceCents: 890000,
          stock: 14,
          isDefault: true,
          configJson: {
            primaryHex: '#FAF7F0',
            accentHex: '#9F6B54',
            trimHex: '#C9A472',
            garmentStyle: 'kemis_netela',
            hasShawl: true,
            metalness: 0.08,
            roughness: 0.82,
            scale: 1.0,
            trimLabel: 'Rose-Gold & Olive Tibeb',
          },
        },
        {
          sku: 'EC-RGP-RGD-NOS',
          name: 'Rose-Gold Tibeb / Dress Only (No Shawl)',
          colorName: 'Rose-Gold Dress Only',
          colorHex: '#C9A472',
          material: 'Fine Shemma Cotton',
          size: 'Small / Medium',
          priceCents: 780000,
          stock: 10,
          isDefault: false,
          configJson: {
            primaryHex: '#FAF7F0',
            accentHex: '#9F6B54',
            trimHex: '#C9A472',
            garmentStyle: 'kemis_netela',
            hasShawl: false,
            metalness: 0.08,
            roughness: 0.82,
            scale: 1.0,
            trimLabel: 'Rose-Gold Hem Bands',
          },
        },
      ],
      attributes: [
        { k: 'Silhouette', v: 'Gathered Empire Waist & Full Pleated Skirt' },
        { k: 'Sleeve Style', v: 'Half-Sleeve with Tibeb Cuff Trim' },
        { k: '3D Try-On', v: 'Live Netela Toggle & Tibeb Palette Switcher' },
      ],
      hotspots: [
        {
          label: 'Double Horizontal Tibeb Hem Bands',
          componentCategory: 'Border Weave',
          description:
            'Two-tier rose-gold and olive geometric floral weave framing the lower pleated skirt.',
          materialSpec: 'Metallic Cotton-Silk Blend',
          measurementLabel: '18 cm Main Band',
          pos: [0, -0.78, 0.48],
          cam: [0.8, -0.4, 2.2],
        },
      ],
      defaultCamera: { pos: [0.35, 0.35, 3.15], target: [0, 0.02, 0] },
      polyCounts: [47800, 18200, 6100],
      fileSizeBytes: 2410000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: 'Crimson Aksum Sweetheart Habesha Kemis',
      slug: 'crimson-sweetheart-habesha-kemis',
      skuPrefix: 'EC-CSK',
      brand: 'Axum Heritage Couture',
      shortDescription:
        'Sleeveless sweetheart-neckline ceremonial gown with structured crimson-and-gold Aksum diamond embroidery across bodice and full skirt.',
      description:
        'A modern festive silhouette blending a structured sweetheart-strap bodice with dense red-and-gold Aksum geometric cross and diamond Tibeb motifs across the waist and multi-tiered hem.',
      basePriceCents: 980000, // 9,800 ETB
      dimensionsJson: { widthMm: 560, heightMm: 1450, depthMm: 160, weightGrams: 940 },
      materialsSummary: 'Ivory Handwoven Cotton, Crimson & Gold Aksum Embroidery',
      modelKey: 'habesha_kemis',
      isFeatured: false,
      primaryImage: '/images/ethiocart/crimson_sweetheart_kemis.jpg',
      variants: [
        {
          sku: 'EC-CSK-CRM-STD',
          name: 'Aksum Crimson & Gold / Sweetheart Sleeveless',
          colorName: 'Aksum Crimson',
          colorHex: '#9B2424',
          material: 'Structured Shemma Cotton',
          size: 'Medium',
          priceCents: 980000,
          stock: 9,
          isDefault: true,
          configJson: {
            primaryHex: '#F9F4E8',
            accentHex: '#9B2424',
            trimHex: '#D4A843',
            garmentStyle: 'kemis_sweetheart',
            hasShawl: false,
            metalness: 0.06,
            roughness: 0.8,
            scale: 1.0,
            trimLabel: 'Aksum Multi-Tier Hem',
          },
        },
        {
          sku: 'EC-CSK-CRM-NET',
          name: 'Aksum Crimson & Gold / With Matching Netela',
          colorName: 'Crimson + Netela',
          colorHex: '#D4A843',
          material: 'Structured Shemma Cotton + Gauze',
          size: 'Large',
          priceCents: 1090000,
          stock: 6,
          isDefault: false,
          configJson: {
            primaryHex: '#F9F4E8',
            accentHex: '#9B2424',
            trimHex: '#D4A843',
            garmentStyle: 'kemis_sweetheart',
            hasShawl: true,
            metalness: 0.06,
            roughness: 0.8,
            scale: 1.0,
            trimLabel: 'Sweetheart + Draped Netela',
          },
        },
      ],
      attributes: [
        { k: 'Neckline', v: 'Structured Sweetheart with Embroidered Straps' },
        { k: 'Skirt Cut', v: 'Full Ballroom Pleated Flare' },
        { k: 'Embroidery', v: 'Multi-Tier Aksum Diamond & Cross Motif' },
      ],
      hotspots: [
        {
          label: 'Embroidered Sweetheart Bodice',
          componentCategory: 'Bodice',
          description:
            'Fitted sleeveless sweetheart bodice with matching embroidered straps and V-waist sash.',
          materialSpec: 'Crimson & Gold Woven Cotton',
          measurementLabel: 'Tailored Fit',
          pos: [0, 0.44, 0.21],
          cam: [0.6, 0.65, 2.0],
        },
      ],
      defaultCamera: { pos: [0.35, 0.35, 3.15], target: [0, 0.02, 0] },
      polyCounts: [49200, 18900, 6400],
      fileSizeBytes: 2520000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: 'Maroon & Gold Embroidered Habesha Gown',
      slug: 'maroon-gold-habesha-gown',
      skuPrefix: 'EC-MGN',
      brand: 'Bole Bridal & Heritage',
      shortDescription:
        'Crisp white A-line gown paired with gold-embroidered deep maroon sheer sleeves, deep maroon hem border, and matching draped shawl.',
      description:
        'Designed for weddings and formal evenings, combining a clean ivory A-line body with rich wine-maroon floral gold-embroidered sleeves, a wide maroon skirt border, and a matching gold-trimmed maroon shawl.',
      basePriceCents: 1050000, // 10,500 ETB
      dimensionsJson: { widthMm: 540, heightMm: 1460, depthMm: 150, weightGrams: 890 },
      materialsSummary: 'Ivory Cotton Crepe, Embroidered Maroon Chiffon, Gold Zari Trim',
      modelKey: 'habesha_kemis',
      isFeatured: false,
      primaryImage: '/images/ethiocart/maroon_gold_habesha_gown.jpg',
      variants: [
        {
          sku: 'EC-MGN-MRN-STD',
          name: 'Wine Maroon & Gold / Full Sleeve + Matching Shawl',
          colorName: 'Wine Maroon',
          colorHex: '#5B1422',
          material: 'Ivory Crepe + Embroidered Chiffon',
          size: 'Medium (With Shawl)',
          priceCents: 1050000,
          stock: 11,
          isDefault: true,
          configJson: {
            primaryHex: '#FAF9F6',
            accentHex: '#5B1422',
            trimHex: '#C89D3C',
            garmentStyle: 'kemis_maroon_gown',
            hasShawl: true,
            metalness: 0.08,
            roughness: 0.74,
            scale: 1.0,
            trimLabel: 'Maroon & Gold Zari',
          },
        },
        {
          sku: 'EC-MGN-EMR-ALT',
          name: 'Deep Emerald & Gold / Full Sleeve + Shawl',
          colorName: 'Deep Emerald',
          colorHex: '#18453B',
          material: 'Ivory Crepe + Embroidered Chiffon',
          size: 'Large (With Shawl)',
          priceCents: 1050000,
          stock: 7,
          isDefault: false,
          configJson: {
            primaryHex: '#FAF9F6',
            accentHex: '#18453B',
            trimHex: '#C89D3C',
            garmentStyle: 'kemis_maroon_gown',
            hasShawl: true,
            metalness: 0.08,
            roughness: 0.74,
            scale: 1.0,
            trimLabel: 'Emerald & Gold Zari',
          },
        },
      ],
      attributes: [
        { k: 'Sleeves', v: 'Sheer Floral Gold-Embroidered Long Sleeves' },
        { k: 'Shawl', v: 'Matching Gold-Laced Maroon Draped Wrap' },
        { k: 'Occasion', v: 'Melse, Weddings & Formal Celebrations' },
      ],
      hotspots: [
        {
          label: 'Maroon Zari Lower Skirt Border',
          componentCategory: 'Skirt Border',
          description:
            'Deep wine-maroon embroidered panel contrasting the crisp ivory A-line body.',
          materialSpec: 'Embroidered Chiffon & Gold Thread',
          measurementLabel: '35 cm Hem Drop',
          pos: [0, -0.78, 0.48],
          cam: [0.9, -0.45, 2.2],
        },
      ],
      defaultCamera: { pos: [0.35, 0.35, 3.15], target: [0, 0.02, 0] },
      polyCounts: [50100, 19200, 6500],
      fileSizeBytes: 2580000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: 'Emerald Woven-Bodice Tiered Ruffle Kemis',
      slug: 'emerald-tiered-ruffle-kemis',
      skuPrefix: 'EC-ERF',
      brand: 'Shiro Meda Weavers',
      shortDescription:
        'Square-neck emerald woven Tibeb bodice with V-point waist, cream crinkle-cotton bishop sleeves, and three-tier ruffled skirt.',
      description:
        'A contemporary Ethiopian dress pairing a tightly woven forest-emerald geometric bodice and matching cuffs with soft cream crinkle cotton bishop sleeves and a three-tier ruffled floor-length skirt.',
      basePriceCents: 920000, // 9,200 ETB
      dimensionsJson: { widthMm: 530, heightMm: 1420, depthMm: 140, weightGrams: 820 },
      materialsSummary: 'Crinkle Shemma Cotton, Hand-Loomed Emerald Geometric Bodice',
      modelKey: 'habesha_kemis',
      isFeatured: false,
      primaryImage: '/images/ethiocart/emerald_ruffle_kemis.jpg',
      variants: [
        {
          sku: 'EC-ERF-EMR-STD',
          name: 'Forest Emerald Bodice / 3-Tier Cream Ruffle',
          colorName: 'Forest Emerald',
          colorHex: '#18453B',
          material: 'Crinkle Cotton + Woven Bodice',
          size: 'Medium',
          priceCents: 920000,
          stock: 13,
          isDefault: true,
          configJson: {
            primaryHex: '#F7F2E3',
            accentHex: '#18453B',
            trimHex: '#C89D3C',
            garmentStyle: 'kemis_emerald_ruffle',
            hasShawl: false,
            metalness: 0.04,
            roughness: 0.86,
            scale: 1.0,
            trimLabel: 'Emerald Woven Bodice & Cuffs',
          },
        },
        {
          sku: 'EC-ERF-IND-ALT',
          name: 'Indigo Woven Bodice / 3-Tier Cream Ruffle',
          colorName: 'Deep Indigo',
          colorHex: '#1F3A5F',
          material: 'Crinkle Cotton + Woven Bodice',
          size: 'Small / Medium',
          priceCents: 920000,
          stock: 8,
          isDefault: false,
          configJson: {
            primaryHex: '#F7F2E3',
            accentHex: '#1F3A5F',
            trimHex: '#C8CED4',
            garmentStyle: 'kemis_emerald_ruffle',
            hasShawl: false,
            metalness: 0.04,
            roughness: 0.86,
            scale: 1.0,
            trimLabel: 'Indigo Woven Bodice',
          },
        },
      ],
      attributes: [
        { k: 'Bodice', v: 'Square-Neck Fitted V-Point Woven Tibeb' },
        { k: 'Sleeves', v: 'Long Cream Bishop Sleeves with Woven Cuffs' },
        { k: 'Skirt', v: 'Three-Tier Ruffled Crinkle Cotton' },
      ],
      hotspots: [
        {
          label: 'Square-Neck Woven Tibeb Bodice',
          componentCategory: 'Bodice',
          description:
            'Deep emerald hand-loomed geometric fabric tailored to a pointed waist silhouette.',
          materialSpec: 'Loomed Cotton & Silk Tibeb',
          measurementLabel: 'V-Point Waistline',
          pos: [0, 0.44, 0.19],
          cam: [0.6, 0.65, 2.0],
        },
      ],
      defaultCamera: { pos: [0.35, 0.35, 3.15], target: [0, 0.02, 0] },
      polyCounts: [48800, 18600, 6200],
      fileSizeBytes: 2470000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: "Men's Ceremonial Cross-Embroidered Tunic",
      slug: 'mens-cross-embroidered-tunic',
      skuPrefix: 'EC-MCT',
      brand: 'Addis Heritage Tailors',
      shortDescription:
        'Stand-collar white tunic featuring an asymmetrical diagonal gold-and-olive woven placket, chest cross embroidery, and tailored trousers.',
      description:
        'Crisp ceremonial white cotton suit featuring a distinctive diagonal floral-embroidered placket sweeping from shoulder to hem, ornate Ethiopian cross and starburst embroidery on the chest and cuffs, and matching tailored trousers.',
      basePriceCents: 760000, // 7,600 ETB
      dimensionsJson: { widthMm: 540, heightMm: 1380, depthMm: 160, weightGrams: 880 },
      materialsSummary: 'Crisp Combed Ethiopian Cotton, Gold & Olive Zari Embroidery',
      modelKey: 'habesha_mens_kuta',
      isFeatured: false,
      primaryImage: '/images/ethiocart/mens_cross_tunic.jpg',
      variants: [
        {
          sku: 'EC-MCT-GLD-STD',
          name: 'Crisp White / Gold & Olive Cross Embroidery',
          colorName: 'Gold & Olive',
          colorHex: '#6C7A3D',
          material: 'Combed Cotton Suit',
          size: 'Medium / Large',
          priceCents: 760000,
          stock: 15,
          isDefault: true,
          configJson: {
            primaryHex: '#FAF9F5',
            accentHex: '#6C7A3D',
            trimHex: '#C89D3C',
            garmentStyle: 'mens_cross_tunic',
            hasShawl: false,
            metalness: 0.06,
            roughness: 0.82,
            scale: 1.0,
            trimLabel: 'Diagonal Placket & Chest Cross',
          },
        },
        {
          sku: 'EC-MCT-GLD-KUT',
          name: 'Crisp White + Matching Draped Kuta Shawl',
          colorName: 'With Draped Kuta',
          colorHex: '#C89D3C',
          material: 'Combed Cotton Suit + Kuta',
          size: 'Large',
          priceCents: 860000,
          stock: 9,
          isDefault: false,
          configJson: {
            primaryHex: '#FAF9F5',
            accentHex: '#6C7A3D',
            trimHex: '#C89D3C',
            garmentStyle: 'mens_cross_tunic',
            hasShawl: true,
            metalness: 0.06,
            roughness: 0.82,
            scale: 1.0,
            trimLabel: 'Cross Tunic + Kuta Wrap',
          },
        },
      ],
      attributes: [
        { k: 'Closure Style', v: 'Asymmetrical Diagonal Embroidered Placket' },
        { k: 'Motifs', v: 'Lalibela Cross & Starburst Chest & Cuff Embroidery' },
        { k: 'Set Includes', v: 'Long Embroidered Tunic & Matching Trousers' },
      ],
      hotspots: [
        {
          label: 'Asymmetrical Placket & Cross Motif',
          componentCategory: 'Embroidery',
          description:
            'Diagonal floral woven ribbon paired with an ornate Ethiopian cross and star emblem on the chest.',
          materialSpec: 'Gold & Olive Zari Thread',
          measurementLabel: 'Full-Length Placket',
          pos: [0.1, 0.4, 0.19],
          cam: [0.6, 0.65, 2.0],
        },
      ],
      defaultCamera: { pos: [0.4, 0.35, 3.15], target: [0, 0.05, 0] },
      polyCounts: [45200, 17400, 5950],
      fileSizeBytes: 2340000,
    },
    {
      categorySlug: 'traditional-clothing',
      name: 'Gondar Double-Layer Netela & Gabi Wrap',
      slug: 'gondar-netela-gabi-wrap',
      skuPrefix: 'EC-NTG',
      brand: 'Gondar Loom Cooperative',
      shortDescription:
        'Airy hand-spun Netela gauze or warm four-ply Gabi wrap finished with colorful Tibeb border stripes, viewable on a 3D drape bust.',
      description:
        'Woven on traditional pit looms in Gondar using unbleached Ethiopian cotton. Ideal for church ceremonies, evening warmth, or pairing with any Habesha Kemis or tunic. Rotate the 3D drape bust and test different Tibeb border palettes live.',
      basePriceCents: 340000, // 3,400 ETB
      dimensionsJson: { widthMm: 900, heightMm: 2200, depthMm: 25, weightGrams: 460 },
      materialsSummary: 'Unbleached Ethiopian Cotton Gauze, Multi-Color Tibeb Border',
      modelKey: 'netela_shawl',
      isFeatured: false,
      primaryImage: '/images/ethiocart/netela_shawl.jpg',
      variants: [
        {
          sku: 'EC-NTG-CRM-NET',
          name: 'Aksum Crimson Border / Classic Netela',
          colorName: 'Aksum Crimson',
          colorHex: '#8E2424',
          material: 'Fine Two-Layer Cotton Gauze',
          size: '220 × 90 cm',
          priceCents: 340000,
          stock: 28,
          isDefault: true,
          configJson: {
            primaryHex: '#F7F4EC',
            accentHex: '#8E2424',
            trimHex: '#D4A843',
            garmentStyle: 'netela_cross',
            hasShawl: true,
            metalness: 0.02,
            roughness: 0.88,
            scale: 1.0,
            trimLabel: 'Crimson & Gold Border',
          },
        },
        {
          sku: 'EC-NTG-EMR-GAB',
          name: 'Emerald & Gold / Heavy 4-Ply Gabi',
          colorName: 'Emerald & Gold',
          colorHex: '#1F4E46',
          material: 'Heavy Four-Ply Cotton Blanket',
          size: '260 × 140 cm',
          priceCents: 480000,
          stock: 15,
          isDefault: false,
          configJson: {
            primaryHex: '#F3EFE4',
            accentHex: '#1F4E46',
            trimHex: '#C89D3C',
            garmentStyle: 'gabi_wrap',
            hasShawl: true,
            metalness: 0.02,
            roughness: 0.92,
            scale: 1.06,
            trimLabel: 'Four-Ply Gabi Weave',
          },
        },
      ],
      attributes: [
        { k: 'Weave Density', v: '2-Ply Netela / 4-Ply Gabi Options' },
        { k: 'Origin', v: 'Gondar Handloom Cooperative' },
        { k: 'Fringe Detail', v: 'Hand-Twisted Cotton Tassels' },
      ],
      hotspots: [
        {
          label: 'Hand-Loomed Tibeb End Band',
          componentCategory: 'Border',
          description:
            'Intricate patterned border framing both ends of the shawl for cross-shoulder draping.',
          materialSpec: 'Dyed Cotton & Metallic Accent',
          measurementLabel: '12 cm Border',
          pos: [0.3, -0.02, 0.2],
          cam: [1.1, 0.2, 2.0],
        },
      ],
      defaultCamera: { pos: [1.4, 0.55, 2.45], target: [0, 0.15, 0] },
      polyCounts: [28400, 11200, 3900],
      fileSizeBytes: 1540000,
    },
    {
      categorySlug: 'coffee-ceremony',
      name: 'Black Clay Jebena & Rekebot Ceremony Set',
      slug: 'addis-jebena-rekebot-coffee-set',
      skuPrefix: 'EC-JBN',
      brand: 'Kechene Pottery Guild',
      shortDescription:
        'Traditional burnished black clay Jebena pot with woven Matot ring, carved Wanza Rekebot tray, four Cini cups, and brass Etanch burner.',
      description:
        'Hand-coiled and stone-burnished in Kechene, Addis Ababa. Includes a narrow-necked black clay Jebena engineered for clean decanting of roasted Yirgacheffe coffee grounds, a braided Matot resting ring, carved hardwood Rekebot stand, four porcelain Cini cups, and a brass incense burner. Use the Explode slider to inspect every ceremony piece.',
      basePriceCents: 420000, // 4,200 ETB
      dimensionsJson: { widthMm: 440, heightMm: 360, depthMm: 290, weightGrams: 3400 },
      materialsSummary: 'Burnished Kechene Clay, Wanza Hardwood, Woven Straw, Porcelain, Brass',
      modelKey: 'jebena_coffee_set',
      isFeatured: true,
      primaryImage: '/images/ethiocart/jebena_coffee_set.jpg',
      variants: [
        {
          sku: 'EC-JBN-BLK-SET',
          name: 'Burnished Black Clay / Walnut Rekebot Set',
          colorName: 'Burnished Black Clay',
          colorHex: '#1C1D1E',
          material: 'Kiln-Smoked Terracotta + Wanza Wood',
          size: 'Complete 7-Piece Set',
          priceCents: 420000,
          stock: 22,
          isDefault: true,
          configJson: {
            primaryHex: '#1E2021',
            accentHex: '#6B4226',
            trimHex: '#C8A55B',
            metalness: 0.08,
            roughness: 0.28,
            scale: 1.0,
            trimLabel: 'Walnut Rekebot + Brass Etanch',
          },
        },
        {
          sku: 'EC-JBN-TER-SET',
          name: 'Ochre Terracotta Clay / Dark Ebony Tray',
          colorName: 'Fired Terracotta',
          colorHex: '#8E442A',
          material: 'Natural Terracotta + Smoked Hardwood',
          size: 'Complete 7-Piece Set',
          priceCents: 450000,
          stock: 11,
          isDefault: false,
          configJson: {
            primaryHex: '#8E442A',
            accentHex: '#3B2518',
            trimHex: '#D4B062',
            metalness: 0.06,
            roughness: 0.36,
            scale: 1.0,
            trimLabel: 'Ebony Tray + Golden Straw',
          },
        },
      ],
      attributes: [
        { k: 'Set Contents', v: 'Jebena, Matot Ring, Rekebot Tray, 4 Cini Cups, Etanch' },
        { k: 'Jebena Capacity', v: '850 ml (8–10 Cini Servings)' },
        { k: 'Pottery Origin', v: 'Kechene Artisan District, Addis Ababa' },
      ],
      hotspots: [
        {
          label: 'Burnished Black Clay Jebena',
          componentCategory: 'Brewing Vessel',
          description:
            'Spherical pot belly retains heat while the slender neck traps roasted grounds during pouring.',
          materialSpec: 'Stone-Burnished Kechene Clay',
          measurementLabel: '850 ml Volume',
          pos: [-0.42, 0.25, 0.1],
          cam: [-1.4, 0.8, 2.1],
        },
        {
          label: 'Porcelain Cini Cups & Rekebot',
          componentCategory: 'Servingware',
          description:
            'Four handleless porcelain Cini cups arranged on a carved wooden Rekebot frame.',
          materialSpec: 'Glazed Porcelain & Wanza Wood',
          measurementLabel: '4 × 75 ml Cups',
          pos: [0.32, -0.1, 0.12],
          cam: [1.3, 0.6, 2.0],
        },
        {
          label: 'Brass Etanch Incense Burner',
          componentCategory: 'Ceremony',
          description:
            'Traditional stemmed brass burner for frankincense (Etan) accompanying the Abol, Tona, and Baraka rounds.',
          materialSpec: 'Cast Brass',
          measurementLabel: '14 cm Height',
          pos: [0.66, -0.08, 0.32],
          cam: [1.5, 0.45, 1.8],
        },
      ],
      defaultCamera: { pos: [2.1, 1.25, 2.55], target: [0, -0.05, 0] },
      polyCounts: [41200, 15800, 5400],
      fileSizeBytes: 2180000,
    },
    {
      categorySlug: 'woven-homeware',
      name: 'Harari Geometric Woven Mesob Table',
      slug: 'harari-woven-mesob-table',
      skuPrefix: 'EC-MSB',
      brand: 'Harar Basketry Guild',
      shortDescription:
        'Hand-coiled hourglass Mesob serving table woven from natural grass with geometric crimson, emerald, and gold motifs and fitted dome lid.',
      description:
        'Crafted over weeks by master weavers in Harar using naturally dyed Akirma grass coiled around stiff core bundles. Designed for communal Injera dining and centerpiece display. Slide the Explode control in 3D to lift the fitted conical lid and inspect the pedestal construction.',
      basePriceCents: 560000, // 5,600 ETB
      dimensionsJson: { widthMm: 620, heightMm: 780, depthMm: 620, weightGrams: 4100 },
      materialsSummary: 'Coiled Akirma Grass, Natural Vegetable Dyes, Leather Rim Trim',
      modelKey: 'mesob_basket',
      isFeatured: false,
      primaryImage: '/images/ethiocart/mesob_basket.jpg',
      variants: [
        {
          sku: 'EC-MSB-HAR-STD',
          name: 'Harari Crimson & Emerald / 6-Person Table',
          colorName: 'Harari Crimson',
          colorHex: '#9B2424',
          material: 'Natural Coiled Akirma Grass',
          size: '62 cm Diameter',
          priceCents: 560000,
          stock: 9,
          isDefault: true,
          configJson: {
            primaryHex: '#FFFFFF',
            accentHex: '#9B2424',
            trimHex: '#1F4E46',
            metalness: 0.02,
            roughness: 0.78,
            scale: 1.0,
            trimLabel: 'Harari Diamond Weave',
          },
        },
        {
          sku: 'EC-MSB-TIG-GLD',
          name: 'Axum Gold & Indigo / Heritage Edition',
          colorName: 'Axum Gold & Indigo',
          colorHex: '#1F3A5F',
          material: 'Fine Tight-Coiled Grass',
          size: '68 cm Diameter',
          priceCents: 640000,
          stock: 6,
          isDefault: false,
          configJson: {
            primaryHex: '#FFFFFF',
            accentHex: '#1F3A5F',
            trimHex: '#C89D3C',
            metalness: 0.02,
            roughness: 0.78,
            scale: 1.06,
            trimLabel: 'Axum Indigo & Gold',
          },
        },
      ],
      attributes: [
        { k: 'Weave Technique', v: 'Tight Hand-Coiled Akirma Grass' },
        { k: 'Dining Capacity', v: '6–8 Guests (Standard Injera Platter)' },
        { k: 'Origin', v: 'Harar Jugol Guild' },
      ],
      hotspots: [
        {
          label: 'Fitted Conical Dome Lid',
          componentCategory: 'Thermal Cover',
          description:
            'Tightly woven dome lid that preserves warmth while showcasing hand-dyed diamond motifs.',
          materialSpec: 'Coiled Grass + Dyed Reed',
          measurementLabel: '62 cm Rim',
          pos: [0, 0.65, 0.32],
          cam: [1.5, 1.15, 2.2],
        },
        {
          label: 'Hourglass Pedestal Base',
          componentCategory: 'Structure',
          description:
            'Self-supporting flared base engineered to balance heavy clay platters safely.',
          materialSpec: 'Reinforced Core Coils',
          measurementLabel: '46 cm Base Foot',
          pos: [0, -0.6, 0.3],
          cam: [1.5, -0.35, 2.2],
        },
      ],
      defaultCamera: { pos: [2.2, 1.25, 2.7], target: [0, 0.05, 0] },
      polyCounts: [38900, 14600, 4800],
      fileSizeBytes: 2040000,
    },
    {
      categorySlug: 'musical-instruments',
      name: 'Wanza Wood & Rawhide Kebero Ceremonial Drum',
      slug: 'wanza-kebero-ceremonial-drum',
      skuPrefix: 'EC-KBR',
      brand: 'Lalibela Acoustic Craft',
      shortDescription:
        'Double-headed Ethiopian Kebero drum carved from seasoned Wanza wood with crisscrossed rawhide tension lacing and calfskin drumheads.',
      description:
        'Hand-hollowed from a single trunk of Ethiopian Wanza wood and tensioned with hand-cut rawhide leather straps across two goat- and calf-parchment heads—one wide low-bass face and one high-tone narrow face. Rotate and explode the 3D model to inspect the shell taper and lacing geometry.',
      basePriceCents: 490000, // 4,900 ETB
      dimensionsJson: { widthMm: 360, heightMm: 580, depthMm: 360, weightGrams: 4600 },
      materialsSummary: 'Seasoned Wanza Hardwood, Stretched Rawhide, Calfskin Parchment',
      modelKey: 'kebero_drum',
      isFeatured: false,
      primaryImage: '/images/ethiocart/kebero_drum.jpg',
      variants: [
        {
          sku: 'EC-KBR-WNZ-STD',
          name: 'Aged Wanza Wood / Natural Rawhide Lacing',
          colorName: 'Aged Wanza',
          colorHex: '#5C3822',
          material: 'Carved Wanza Hardwood',
          size: '58 cm Ceremonial',
          priceCents: 490000,
          stock: 12,
          isDefault: true,
          configJson: {
            primaryHex: '#5C3822',
            accentHex: '#8A5632',
            metalness: 0.04,
            roughness: 0.48,
            scale: 1.0,
            trimLabel: 'Natural Rawhide Lacing',
          },
        },
        {
          sku: 'EC-KBR-EBN-PRO',
          name: 'Smoked Walnut Finish / Deep Espresso Lacing',
          colorName: 'Smoked Walnut',
          colorHex: '#332016',
          material: 'Oil-Rubbed Hardwood',
          size: '64 cm Concert',
          priceCents: 570000,
          stock: 7,
          isDefault: false,
          configJson: {
            primaryHex: '#332016',
            accentHex: '#5E3820',
            metalness: 0.06,
            roughness: 0.42,
            scale: 1.06,
            trimLabel: 'Concert Tension Straps',
          },
        },
      ],
      attributes: [
        { k: 'Shell Material', v: 'Hand-Hollowed Wanza Trunk' },
        { k: 'Drumheads', v: 'Dual-Pitch Calfskin & Goatskin Parchment' },
        { k: 'Tuning System', v: '16-Point Crisscrossed Rawhide Lacing' },
      ],
      hotspots: [
        {
          label: 'Wide Bass Parchment Head',
          componentCategory: 'Acoustic Face',
          description:
            'Tensioned primary drumhead tuned for deep resonant bass pulses in traditional rhythms.',
          materialSpec: 'Cured Calfskin Parchment',
          measurementLabel: 'Ø 36 cm',
          pos: [0, 0.72, 0.25],
          cam: [1.2, 1.35, 1.9],
        },
        {
          label: 'Crisscrossed Rawhide Tension Lacing',
          componentCategory: 'Tuning',
          description:
            'Continuous hand-braided rawhide network transferring uniform tension between both heads.',
          materialSpec: 'Cured Ethiopian Rawhide',
          measurementLabel: '16 Anchor Points',
          pos: [0.42, 0, 0.24],
          cam: [1.6, 0.2, 1.8],
        },
      ],
      defaultCamera: { pos: [2.1, 1.15, 2.45], target: [0, 0, 0] },
      polyCounts: [34600, 13400, 4500],
      fileSizeBytes: 1890000,
    },
  ];

  for (const item of catalogSeed) {
    const [insertedProduct] = await db
      .insert(products)
      .values({
        categoryId: catBySlug[item.categorySlug],
        name: item.name,
        slug: item.slug,
        skuPrefix: item.skuPrefix,
        brand: item.brand,
        shortDescription: item.shortDescription,
        description: item.description,
        basePriceCents: item.basePriceCents,
        dimensionsJson: item.dimensionsJson,
        materialsSummary: item.materialsSummary,
        modelKey: item.modelKey,
        isPublished: true,
        isFeatured: item.isFeatured,
      })
      .returning();

    await db.insert(productImages).values({
      productId: insertedProduct.id,
      url: item.primaryImage,
      altText: `${item.name} studio photograph`,
      isPrimary: true,
      sortOrder: 0,
    });

    await db.insert(productAttributes).values(
      item.attributes.map((a, idx) => ({
        productId: insertedProduct.id,
        attrKey: a.k,
        attrValue: a.v,
        sortOrder: idx,
      }))
    );

    for (const v of item.variants) {
      const [insertedVariant] = await db
        .insert(productVariants)
        .values({
          productId: insertedProduct.id,
          sku: v.sku,
          name: v.name,
          colorName: v.colorName,
          colorHex: v.colorHex,
          material: v.material,
          size: v.size,
          priceCents: v.priceCents,
          configJson: v.configJson,
          isDefault: v.isDefault,
          active: true,
        })
        .returning();

      await db.insert(inventory).values({
        variantId: insertedVariant.id,
        totalStock: v.stock,
        reservedStock: 0,
        reorderPoint: 4,
        warehouseLocation: 'ET-ADD-01',
      });
    }

    const [asset] = await db
      .insert(product3dAssets)
      .values({
        productId: insertedProduct.id,
        primaryFormat: 'GLB',
        arReady: true,
        usdzUrl: `/api/assets/ar/${item.slug}.usdz`,
        thumbnailUrl: item.primaryImage,
        defaultCameraJson: item.defaultCamera as {
          pos: [number, number, number];
          target: [number, number, number];
        },
      })
      .returning();

    await db.insert(product3dModelVersions).values({
      assetId: asset.id,
      versionNumber: 1,
      label: 'Initial Photogrammetry Pass',
      status: 'ARCHIVED',
      sourceType: 'PHOTOGRAMMETRY',
      polyCountLod0: Math.round(item.polyCounts[0] * 1.65),
      polyCountLod1: Math.round(item.polyCounts[1] * 1.5),
      polyCountLod2: Math.round(item.polyCounts[2] * 1.4),
      fileSizeBytes: Math.round(item.fileSizeBytes * 1.8),
      textureResolution: '4096x4096 PNG (Uncompressed)',
      normalValidated: true,
      materialValidated: true,
      optimizationNotes: 'Superseded by Draco + KTX2 LOD pipeline.',
      approvedByUserId: operatorId,
      approvedAt: new Date(Date.now() - 86400000 * 14),
    });

    const [v2] = await db
      .insert(product3dModelVersions)
      .values({
        assetId: asset.id,
        versionNumber: 2,
        label: 'Production WebGL LOD0–LOD2',
        status: 'PUBLISHED',
        sourceType: 'PHOTOGRAMMETRY',
        polyCountLod0: item.polyCounts[0],
        polyCountLod1: item.polyCounts[1],
        polyCountLod2: item.polyCounts[2],
        fileSizeBytes: item.fileSizeBytes,
        textureResolution: '2048x2048 KTX2/WebP',
        normalValidated: true,
        materialValidated: true,
        optimizationNotes: 'Mesh decimated with silhouette preservation; PBR textile/clay materials validated.',
        approvedByUserId: operatorId,
        approvedAt: new Date(Date.now() - 86400000 * 4),
        publishedAt: new Date(Date.now() - 86400000 * 4),
      })
      .returning();

    await db
      .update(product3dAssets)
      .set({ publishedVersionId: v2.id })
      .where(eq(product3dAssets.id, asset.id));

    await db.insert(product3dHotspots).values(
      item.hotspots.map((h, idx) => ({
        productId: insertedProduct.id,
        label: h.label,
        componentCategory: h.componentCategory,
        description: h.description,
        materialSpec: h.materialSpec,
        measurementLabel: h.measurementLabel,
        posX: h.pos[0],
        posY: h.pos[1],
        posZ: h.pos[2],
        cameraX: h.cam[0],
        cameraY: h.cam[1],
        cameraZ: h.cam[2],
        sortOrder: idx,
      }))
    );

    const [job] = await db
      .insert(reconstructionJobs)
      .values({
        productId: insertedProduct.id,
        provider: 'PHOTOGRAMMETRY',
        status: 'COMPLETED',
        progressPct: 100,
        stageMessage: 'Optimization complete. LOD0–LOD2 & AR USDZ verified.',
        inputAssetLocation: `private/captures/${item.slug}/batch-002`,
        outputAssetLocation: `public/models/${item.slug}/v2`,
        generatedVersionId: v2.id,
        qualityScore: 97.4,
        createdByUserId: operatorId,
        processingStartedAt: new Date(Date.now() - 86400000 * 5),
        processingCompletedAt: new Date(Date.now() - 86400000 * 5 + 420000),
      })
      .returning();

    await db.insert(reconstructionInputs).values([
      {
        jobId: job.id,
        fileName: `${item.slug}_turntable_ring_01.jpg`,
        storageKey: `private/captures/${item.slug}/ring_01.jpg`,
        mimeType: 'image/jpeg',
        fileSizeBytes: 4210880,
        validationStatus: 'VALID',
        checksumSha256: 'e3b0c44298fc1c149afbf4c8996fb924',
      },
      {
        jobId: job.id,
        fileName: `${item.slug}_elevation_45deg_ring_02.jpg`,
        storageKey: `private/captures/${item.slug}/ring_02.jpg`,
        mimeType: 'image/jpeg',
        fileSizeBytes: 4389120,
        validationStatus: 'VALID',
        checksumSha256: '8f434346648f6b96df89dda901c5176b',
      },
    ]);

    await db.insert(reconstructionOutputs).values([
      {
        jobId: job.id,
        assetType: 'LOD0',
        storageKey: `public/models/${item.slug}/v2/lod0.glb`,
        format: 'GLB',
        fileSizeBytes: item.fileSizeBytes,
        polyCount: item.polyCounts[0],
      },
      {
        jobId: job.id,
        assetType: 'LOD1',
        storageKey: `public/models/${item.slug}/v2/lod1.glb`,
        format: 'GLB',
        fileSizeBytes: Math.round(item.fileSizeBytes * 0.45),
        polyCount: item.polyCounts[1],
      },
      {
        jobId: job.id,
        assetType: 'LOD2',
        storageKey: `public/models/${item.slug}/v2/lod2.glb`,
        format: 'GLB',
        fileSizeBytes: Math.round(item.fileSizeBytes * 0.18),
        polyCount: item.polyCounts[2],
      },
      {
        jobId: job.id,
        assetType: 'USDZ',
        storageKey: `public/models/${item.slug}/v2/ar_preview.usdz`,
        format: 'USDZ',
        fileSizeBytes: Math.round(item.fileSizeBytes * 1.15),
        polyCount: item.polyCounts[1],
      },
    ]);

    if (item.isFeatured) {
      await db.insert(reviews).values({
        productId: insertedProduct.id,
        userId: reviewerId,
        rating: 5,
        title: 'Authentic craft and helpful 3D preview',
        comment:
          'Being able to inspect the Tibeb pattern and toggle the shawl right on the 3D model made choosing the exact finish effortless. Delivery in Addis Ababa was fast and well packaged.',
        verifiedPurchase: true,
        status: 'APPROVED',
      });
    }
  }

  // 5. Seed Active Ethiopian Birr Coupons
  await db
    .insert(coupons)
    .values([
      {
        code: 'ETHIO10',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        minPurchaseCents: 200000, // 2,000 ETB
        maxUses: 500,
        maxUsesPerUser: 2,
        active: true,
      },
      {
        code: 'BIRR500',
        discountType: 'FIXED',
        discountValue: 50000, // 500 ETB off
        minPurchaseCents: 500000, // 5,000 ETB
        maxUses: 250,
        maxUsesPerUser: 1,
        active: true,
      },
    ])
    .onConflictDoNothing();

  await db.insert(auditLogs).values({
    actorUserId: operatorId,
    actorEmail: 'dawit.tesfaye@ethiocart.studio',
    action: 'CATALOG_INITIALIZED',
    entityType: 'SYSTEM',
    entityId: 'bootstrap',
    metadataJson: { productsSeeded: catalogSeed.length, publishedVersions: catalogSeed.length },
  });
}
