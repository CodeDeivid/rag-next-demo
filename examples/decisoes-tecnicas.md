# Decisões técnicas e trade-offs

_Documento de exemplo. Cada decisão abaixo existe no código e tem um motivo registrado._

## Embedding fora da transação

O upload gera embeddings antes de abrir a transação no banco. Gerar embedding dentro da transação segurava
uma conexão do pool durante a chamada de rede, e com o pool de 5 conexões isso podia travar tudo. Agora a
transação só escreve.

## Limite de uso em três camadas

O chat tem limite por sessão, por IP e um orçamento global diário contado em chamadas ao provedor. O limite
por IP existe porque apagar o cookie não pode zerar a cota, e o limite diário por IP impede que uma pessoa
gaste sozinha o orçamento de todos. Os contadores ficam no Postgres, então valem entre instâncias serverless.

## Busca com filtro por sessão

O índice HNSW devolve os vizinhos mais próximos de todo mundo e só depois aplica o filtro da sessão, o que
poderia esconder os trechos de quem tem poucos dados. Por isso a busca liga a varredura iterativa do
pgvector em modo estrito, que continua lendo o índice até achar trechos suficientes sem perder a ordem.

## Limite de corpo de requisição

O limite de tamanho é conferido duas vezes: pelo Content-Length, e de novo contando os bytes enquanto o
corpo é lido, porque o cabeçalho é opcional. O limite de upload é 4 MB para caber no teto de corpo das
funções na Vercel.

## Modelo gratuito

A geração e os embeddings usam modelos gratuitos do OpenRouter. O trade-off é o limite por minuto, que a
interface trata com uma mensagem clara em vez de um erro genérico.

## Por que não é busca híbrida

A busca é só vetorial. Combinar com busca por texto completo melhora termos exatos, como siglas e
códigos, e é o próximo passo natural se o conjunto de documentos crescer.
