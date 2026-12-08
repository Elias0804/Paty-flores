This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Conteúdo da loja e taxas de entrega

Administradores podem personalizar textos, imagem de destaque, dicas e cores da página inicial em **Administração > Conteúdo e aparência da página principal**. As alterações são salvas no backend.

Em **Taxas por bairro ou rua**, cadastre valores fixos para as regiões atendidas. A regra de rua tem prioridade sobre a regra de bairro; o checkout consulta a taxa automaticamente conforme o endereço é preenchido. Sem uma regra correspondente, o cliente recebe um aviso e não pode confirmar o pedido. Não há cálculo por distância.

Ao atualizar um ambiente existente, aplique as migrações na pasta `backend` com `npx prisma migrate deploy`.

No painel, cada categoria aceita uma imagem própria, e as dicas de cuidado podem ser adicionadas, removidas e vinculadas a um produto. O telefone público do WhatsApp é configurado na personalização da loja; o botão de contato aparece na página inicial quando há um número válido.

Para importar o catálogo do WhatsApp Business, configure `WHATSAPP_ACCESS_TOKEN` e `WHATSAPP_CATALOG_ID` no ambiente do backend usando credenciais válidas fornecidas pela Meta. A versão Graph API padrão é `v27.0` e pode ser substituída em `WHATSAPP_GRAPH_API_VERSION`. Reinicie a API e use **Sincronizar catálogo** no painel. O token deve permanecer somente no servidor. A integração usa a [Graph API oficial de produtos do catálogo](https://developers.facebook.com/docs/marketing-api/reference/product-catalog/products/) e importa os campos do produto, imagem e preço em BRL; novos produtos entram com estoque zero, que deve ser verificado antes da venda.

## Pedidos, pagamentos e notificações

Em **Administração > Contato, retirada e pagamento**, configure o WhatsApp comercial, endereço/referência, CNPJ, link do mapa, chave Pix e link de pagamento. Os dados informados para a loja são os valores iniciais; o administrador pode atualizá-los. A retirada tem taxa zero. Entregas continuam exigindo uma taxa por rua ou bairro e são recusadas quando o local está na lista **Locais sem entrega**.

Pedidos online podem ser criados das 8h às 17h no fuso `America/Sao_Paulo`; a API repete essa validação no servidor. A loja física pode ser informada como aberta 24 horas, mas isso não altera o horário de recebimento de pedidos online. O checkout prepara uma conversa individual com a loja no WhatsApp; o cliente precisa confirmar o envio, e a equipe pode encaminhar os dados ao grupo interno.

Para habilitar e-mails de pedidos, códigos de recuperação e alertas de preço, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` e `SMTP_FROM`. `STORE_NOTIFICATION_EMAIL` é opcional e recebe uma cópia das confirmações de pedidos. Alertas de preço são enviados apenas a clientes que ativaram essa autorização no cadastro ou perfil.

Para códigos de verificação pelo WhatsApp, configure `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_AUTH_TEMPLATE_NAME`, `WHATSAPP_AUTH_TEMPLATE_LANGUAGE` e as credenciais Meta usadas pela API. O modelo deve ser aprovado pela Meta para autenticação, com código e botão. O cliente precisa verificar o próprio número antes de poder usá-lo para recuperar a senha. Tokens e senhas devem permanecer apenas nas variáveis de ambiente do backend.

Os envios ficam em uma fila persistente e são processados pelo worker do backend; o painel administrativo mostra a configuração, pendências e últimas falhas. Após atualizar um ambiente, aplique as migrações na pasta `backend` com `npx prisma migrate deploy`.
