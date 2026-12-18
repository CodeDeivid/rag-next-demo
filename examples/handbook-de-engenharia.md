# Handbook de engenharia

_Documento fictício, usado só para demonstrar o app. Qualquer semelhança com uma empresa real é coincidência._

## Code review

Todo pull request precisa de uma aprovação antes do merge. O prazo para a primeira resposta é de um dia
útil. Mudanças com mais de 400 linhas devem ser divididas, a menos que sejam geradas por ferramenta.

## Deploy

O deploy em produção é feito de segunda a quinta, até as 16h. Sexta-feira só entra correção urgente. Todo
deploy usa feature flag quando a mudança altera comportamento visível para o usuário.

## Plantão

Quem está de plantão responde alertas em até 15 minutos, 24 horas por dia, durante a semana de escala. O
plantão é rotativo, tem compensação em folga e termina com uma passagem escrita para a próxima pessoa.

## Registro de decisões

Decisões de arquitetura são registradas em ADRs curtos: contexto, decisão e consequências. Um ADR aceito só
muda com outro ADR, nunca editando o antigo.

## Testes

Código novo com regra de negócio precisa de teste unitário. Fluxos críticos, como login e pagamento, têm
teste de ponta a ponta rodando a cada pull request. A meta de cobertura é um piso, não um objetivo.
