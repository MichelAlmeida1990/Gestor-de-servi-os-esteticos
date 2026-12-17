-- Slug público do salão para a página de agendamento (/agendar/<slug>).
-- Bancos criados antes das migrations versionadas (via `prisma db push`)
-- devem marcar esta migration como aplicada após rodar o SQL, ou usar
-- `prisma migrate resolve --applied 20261217120000_add_establishment_slug`
-- se a coluna já existir.
ALTER TABLE "establishments" ADD COLUMN IF NOT EXISTS "slug" TEXT;

-- Backfill a partir do nome (remove acentos comuns do pt-BR).
UPDATE "establishments"
SET "slug" = trim(both '-' from regexp_replace(
  translate(lower("name"),
    'áàâãäéèêëíìîïóòôõöúùûüçñ',
    'aaaaaeeeeiiiiooooouuuucn'),
  '[^a-z0-9]+', '-', 'g'))
WHERE "slug" IS NULL;

UPDATE "establishments" SET "slug" = 'salao' WHERE "slug" IS NULL OR "slug" = '';

-- Deduplica slugs repetidos com sufixo do id.
UPDATE "establishments" e
SET "slug" = e."slug" || '-' || substr(e."id", 1, 6)
WHERE EXISTS (
  SELECT 1 FROM "establishments" o
  WHERE o."slug" = e."slug" AND o."id" < e."id"
);

ALTER TABLE "establishments" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "establishments_slug_key" ON "establishments"("slug");
