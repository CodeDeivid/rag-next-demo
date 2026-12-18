# Como este projeto funciona

_Documento de exemplo, escrito em cima do código real deste repositório._

## O que é

O RAG Next Demo é um chat que responde só a partir dos documentos que a pessoa envia. Cada afirmação
vem com uma citação numerada, e o painel lateral mostra o trecho exato que sustentou a resposta.

## Como a busca funciona

Cada documento é dividido em trechos de até 800 caracteres, com 150 de sobreposição. Cada trecho vira um
vetor de 2048 dimensões, guardado no Postgres com pgvector como halfvec e indexado com HNSW. A pergunta
também vira vetor, e a busca traz os 5 trechos mais próximos por distância de cosseno.

## Nota mínima

Trechos com similaridade abaixo de 20% não vão para o modelo. Eles aparecem no inspetor como "fora da
resposta", para dar para ver o que a busca descartou. Isso reduz ruído e gasto de tokens, e evita que o
modelo tente justificar um trecho que não tem a ver com a pergunta.

## Respostas sem inventar

O prompt obriga o modelo a usar só os trechos numerados e a responder exatamente "não encontrei nos
documentos" quando eles não cobrem a pergunta. A interface troca essa frase por um aviso que diz o que
fazer em seguida. Um segundo agente confere se cada afirmação tem apoio nos trechos e mostra o veredito.

## Segurança

O texto dos documentos é tratado como dado, nunca como instrução. As tags de trecho são escapadas, imagens
remotas não são renderizadas e o prompt manda ignorar ordens escritas dentro dos arquivos. Uma suíte de
red team testa injeção indireta, tag de fechamento falsa, vazamento por imagem em markdown e vazamento do
prompt de sistema.

## Dados e privacidade

Cada visitante recebe uma sessão anônima por cookie httpOnly. Documentos, conversas e feedbacks pertencem à
sessão e nenhuma consulta funciona sem ela. Uploads somem em 24 horas, e conversas e feedbacks em 7 dias.
