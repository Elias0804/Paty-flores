# Paty Flores

Loja virtual com frontend Next.js, API Express/Prisma e PostgreSQL.

## Requisitos

- Node.js 22 ou superior
- npm
- Docker Desktop com Compose (para subir o PostgreSQL ou toda a aplicação)

## Subir a aplicação com Docker

1. Copie `.env.example` para `.env` e substitua os valores de exemplo. Use uma senha PostgreSQL URL-safe e um `JWT_SECRET` aleatório com pelo menos 32 caracteres. Não reutilize os valores de exemplo em produção.
2. Execute `docker compose up --build`.
3. Abra `http://localhost:3001`. A API fica disponível em `http://localhost:4000`.

O Compose aguarda o banco ficar saudável, aplica as migrations e então inicia a API e o frontend. Para parar os serviços, use `docker compose down`; os dados do PostgreSQL permanecem no volume. Para apagar os dados, remova o volume explicitamente com `docker compose down --volumes`.

Em produção, defina `NEXT_PUBLIC_API_URL` como a URL pública da API e `FRONTEND_URL` como a URL pública do site antes de construir/subir os serviços. `NEXT_PUBLIC_API_URL` é incorporada ao bundle do frontend no build. Configure `ADMIN_EMAIL` e `ADMIN_PASSWORD` juntos para criar o administrador inicial; a senha precisa ter pelo menos 12 caracteres. Guarde todos os segredos em um gerenciador de segredos e nunca os coloque no frontend.

## Desenvolvimento local

1. Copie `.env.example` para `.env` e configure as credenciais do PostgreSQL. O Compose usa essas variáveis.
2. Copie `backend/.env.example` para `backend/.env` e ajuste `DATABASE_URL` para usar as mesmas credenciais, com `localhost` como host.
3. Copie `frontend/.env.example` para `frontend/.env.local` se a API não estiver em `http://localhost:4000`.
4. Instale as dependências em cada pacote: `npm ci` na raiz, em `backend` e em `frontend`.
5. Inicie o banco com `docker compose up -d postgres`.
6. Em `backend`, execute `npx prisma migrate deploy`; depois, na raiz, execute `npm run dev`.

O frontend de desenvolvimento usa a porta 3001. Para verificar o projeto, execute `npm test`, `npm run lint` e `npm run build` na raiz.

## Catálogo do WhatsApp Business

Veja o [guia de configuração e importação do catálogo](./docs/INTEGRACAO_WHATSAPP.md). O token Meta deve ser configurado somente no backend. A tela Administração > Integração de catálogo permite testar a conexão, visualizar os itens que serão criados/atualizados e importar os produtos válidos.

## Funcionalidades operacionais

- Pedidos online são aceitos das 8h às 17h no fuso `America/Sao_Paulo`.
- Entregas exigem taxa configurada para rua ou bairro; retirada na loja não tem taxa.
- No checkout, o cliente pode distribuir os itens entre endereços salvos e ver a taxa de entrega vigente para cada endereço. A taxa específica da rua prevalece sobre a do bairro. A impressão custa R$ 5,00 por mensagem preenchida.
- O envio do pedido registra a venda no painel administrativo. A equipe pode responder com a forma e as instruções de pagamento, que ficam disponíveis no pedido e são enviadas por e-mail.
- Notificações por e-mail e WhatsApp são opcionais e dependem das variáveis SMTP/Meta descritas em `backend/.env.example`.
- Aplique migrations antes de atualizar uma instalação existente.
