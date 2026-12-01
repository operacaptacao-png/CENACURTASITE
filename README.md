# CenaCurta Audiovisual

Site institucional da produtora CenaCurta: trabalhos, colaboradores, ferramentas abertas e contato.

O site principal é independente do aplicativo DECUPA.

## Publicação

Hospedagem no Vercel, via branch `main`.

## Contatos

O formulário `/api/contact` e a área `/admin.html` exigem a configuração das variáveis de ambiente no servidor. Nenhuma senha deve ser armazenada no repositório.

## CenaCurta Admin — aplicativo instalável

O painel privado em `/admin.html` agora oferece um manifesto PWA e um service worker limitado
ao escopo `/admin.html`. O aplicativo não guarda dados de contatos em cache nem disponibiliza
mensagens em notificações: ao tocar no alerta, o operador abre o painel e precisa estar autenticado.

### Ativar push (Vercel)

1. Gere o par de chaves VAPID com `npx web-push generate-vapid-keys`.
2. Configure em **Production** as variáveis `CENACURTA_VAPID_PUBLIC_KEY`,
   `CENACURTA_VAPID_PRIVATE_KEY` e `CENACURTA_VAPID_SUBJECT`
   (exemplo de subject: `mailto:seu-email@dominio.com`).
3. Faça um novo deploy; sem essas variáveis, cadastros e painel continuam funcionando normalmente.
4. Entre no painel em HTTPS no aparelho e toque em **Ativar notificações**. No iPhone/iPad,
   primeiro use o Safari > Compartilhar > Adicionar à Tela de Início e abra o app instalado.
5. Envie um cadastro de teste e confirme o recebimento. Use **Desativar notificações** para cancelar
   a inscrição deste dispositivo.

O push só é disparado depois que o contato foi salvo no Upstash. Falhas de push não eliminam
cadastros; inscrições inválidas são removidas automaticamente em respostas 404/410.
Os endpoints de inscrição são protegidos por sessão administrativa, e a página não guarda senhas
nem cadastros no service worker.

**Observação:** em Android, a instalação pode depender dos critérios do navegador e dos ícones
compatíveis. Se o dispositivo não oferecer instalação direta, o painel continua acessível no
navegador. Faça testes reais em Android e iOS antes de considerar o serviço concluído.
