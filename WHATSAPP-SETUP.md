# Confirmação WhatsApp e cancelamento — Fluxo Real

O agendamento público permanece válido mesmo quando o WhatsApp está indisponível.
Nenhuma mensagem é enviada sem o consentimento explícito do cliente na tela de reserva.

## Preparação na Meta

1. Configure a **WhatsApp Business Platform (Cloud API)** para o número que enviará
   mensagens em nome do Fluxo Real. O WhatsApp Business comum, usado manualmente,
   não fornece sozinho o envio automático pela API.
2. No WhatsApp Manager, aprove um template de categoria **Utility**, idioma `pt_BR`,
   chamado `fluxo_real_agendamento_confirmado`. Corpo sugerido:

   > Olá {{1}}, seu agendamento na {{2}} foi recebido. Serviço: {{3}}.
   > Data e hora: {{4}}. Profissional: {{5}}. Endereço: {{6}}.
   > Para cancelar online com pelo menos 3 horas de antecedência, use o botão abaixo.

   Crie um botão **Visit website** com URL dinâmica:
   `https://fluxoreal.net.br/cancelar/{{1}}`. O parâmetro do botão é um token
   individual da reserva, gerado no servidor. O corpo e o botão devem ter
   exatamente as posições acima; ajuste o nome no código se optar por outro.
3. Cadastre na Vercel, em **Production**, as variáveis privadas
   `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
   `WHATSAPP_GRAPH_API_VERSION` (formato `vNN.N`),
   `WHATSAPP_BOOKING_TEMPLATE` e `BOOKING_CANCELLATION_SECRET`.
   Gere este último com `openssl rand -hex 32` e preserve seu valor.
   Nunca prefixe estas variáveis com `NEXT_PUBLIC_`.
4. Faça um novo deploy para as variáveis entrarem em vigor.

## Verificação

Faça uma reserva de teste com número WhatsApp autorizado, marcando a caixa de
consentimento. Confirme serviço, dia, hora, profissional, barbearia e endereço
na mensagem recebida. Use o botão de cancelamento antes do limite de 3 horas:
o status da reserva deve virar `cancelado`, o horário deve voltar a ficar livre
e o evento correspondente deve desaparecer do Google Agenda. Repita sem marcar
a caixa: a reserva deve acontecer normalmente e nenhuma mensagem deve sair.

O aceite da API da Meta confirma o recebimento da solicitação de envio, não a
entrega ao telefone. Para acompanhamento de entrega e tentativas automáticas,
é necessário configurar o webhook de status da Meta em uma etapa posterior.
O prazo online está fixado no servidor em **3 horas**. A tela de configurações
anterior mostrava uma taxa/janela editável sem persistir esses campos; essa
interface não altera a regra de cancelamento online.
