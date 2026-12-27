# Integração do catálogo do WhatsApp Business

## O que a integração faz

A loja lê o catálogo associado à conta Meta, importa nome, descrição, preço em BRL, categoria, marca e imagem, e mantém o identificador do produto de origem para reconhecer atualizações futuras. A integração não publica nem altera itens no catálogo da Meta.

- Produto novo é criado com estoque **zero**; o estoque local precisa ser conferido antes da venda.
- Na atualização, os dados importados e o preço acompanham o catálogo Meta; o estoque local é preservado.
- Produtos sem ID/nome, preço BRL válido ou URLs HTTPS aceitas são ignorados e aparecem no relatório. IDs repetidos também são ignorados.
- As imagens são referenciadas pela URL HTTPS do catálogo; não são copiadas para o servidor.

## Preparar acesso na Meta

1. No [Commerce Manager](https://business.facebook.com/commerce/), selecione ou crie o catálogo que será usado pela loja e confirme que ele está associado ao negócio/conta corretos.
2. Em [Meta for Developers](https://developers.facebook.com/apps/), selecione ou crie um app empresarial e configure o acesso de um usuário do sistema/integração ao negócio e ao catálogo. Gere um token de servidor com a permissão de gerenciamento/leitura de catálogo exigida pela configuração da Meta (`catalog_management`) e conceda acesso ao catálogo correto.
3. Copie o **ID numérico do catálogo**, não o ID do número de telefone do WhatsApp.
4. Configure no ambiente privado do backend:
   - `WHATSAPP_ACCESS_TOKEN`: token de acesso do servidor;
   - `WHATSAPP_CATALOG_ID`: ID numérico do catálogo;
   - `WHATSAPP_GRAPH_API_VERSION`: opcional; usa `v27.0` quando omitido.
5. Em desenvolvimento local, grave as variáveis em `backend/.env` e reinicie a API. Em Docker/produção, configure-as no `.env` raiz ou no gerenciador de segredos do ambiente e recrie/reinicie o serviço backend. Não use `NEXT_PUBLIC_` para o token e não o envie por chat, commit ou navegador.

Consulte a documentação oficial da Meta para [catálogos de produtos](https://developers.facebook.com/docs/marketing-api/reference/product-catalog/products/) e as permissões/tokens disponíveis para o seu tipo de conta. A Meta pode exigir revisão do app, atribuição de ativos ou configuração adicional do negócio.

## Verificar e importar

1. Entre como administrador e abra Administração > Integração de catálogo.
2. A área mostra se as variáveis foram encontradas e qual versão da Graph API está configurada; não mostra o token.
3. Clique **Verificar catálogo**. Essa etapa consulta a Meta sem gravar produtos e apresenta quantidade total, produtos novos, atualizações previstas e erros dos primeiros itens inválidos.
4. Corrija no Commerce Manager os dados apontados. Depois, verifique novamente.
5. Clique **Importar produtos** para aplicar os itens válidos. A API consulta o catálogo novamente no momento da importação; a prévia não reserva nem congela os dados.
6. Confira os produtos importados e cadastre o estoque no painel antes de disponibilizá-los.

Se a verificação falhar, confirme se o token não expirou, se o token tem acesso ao catálogo selecionado, se a permissão de catálogo foi concedida e se o ID numérico está correto. A mensagem da Graph API e o código HTTP são mostrados no painel; os segredos permanecem no backend.
