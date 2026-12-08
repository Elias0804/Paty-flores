UPDATE "store_settings"
SET "content" = jsonb_set(
  "content",
  '{paymentFeatureValue}',
  to_jsonb('Pix, link de pagamento e WhatsApp'::text),
  true
)
WHERE "id" = 'store'
  AND "content"->>'paymentFeatureValue' IN ('Cartão e Pix', 'cartão, pix e boleto');
