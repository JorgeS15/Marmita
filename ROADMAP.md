# Roadmap

A versão atual é a [v1.19.1](CHANGELOG.md). As prioridades abaixo são propostas e podem mudar com o feedback de quem usa a Marmita.

Esforço: **P** = pequeno (umas horas) · **M** = médio (1–2 dias) · **G** = grande (vários dias).

---

## Proposta para a v1.20.0

A primeira prioridade é o **histórico de movimentos de stock**. Quando o número de doses não bate certo, deve ser possível descobrir o que mudou, quem fez a alteração e se já foi sincronizada.

| Melhoria | O que se pretende |
|---|---|
| **Histórico de movimentos de stock** | Consultar por item e local a data, a pessoa, o motivo e as quantidades antes e depois de cada movimento. Um reenvio da mesma operação deve gerar um único registo. |
| **Centro de sincronização** | Ver a última sincronização bem-sucedida, as alterações por enviar, os erros e os conflitos. Permitir repetir o envio e resolver conflitos no mesmo ecrã. |
| **Várias semanas offline** | Escolher quantas semanas guardar no dispositivo e navegar entre elas sem rede. Ao renovar a cópia, preservar as alterações pendentes de semanas anteriores. |
| **Desfazer uma preparação offline** | Reabrir uma preparação concluída, repor os ingredientes efetivamente descontados e reconciliar as doses produzidas com as refeições já consumidas. |
| **Repartir doses offline** | Ao concluir uma preparação, distribuir as doses por vários locais. Por exemplo, guardar duas no frigorífico e congelar três. Após a sincronização, conferir o total e as reservas em cada local. |
| **Alertas de stock e validade** | Avisar quando as doses livres descem abaixo de um limite escolhido e permitir ajustar a antecedência dos avisos de validade já existentes. |
| **Widget Android** | Mostrar quando a app sincronizou pela última vez e se há alterações pendentes no dispositivo. Distinguir essa informação da hora em que o widget consultou as refeições. |

### Como validar

- Concluir uma preparação sem rede, repartir doses por dois locais, confirmar um consumo e desfazer a conclusão. Comparar o stock, as reservas e o histórico antes e depois de sincronizar.
- Editar semanas diferentes sem rede, fechar a app e voltar a abri-la. Simular uma alteração concorrente noutro dispositivo e verificar que o conflito fica visível até ser resolvido.
- Confirmar num dispositivo Android que o widget distingue dados desatualizados de uma sincronização concluída, mesmo quando o navegador não permite enviar alterações em segundo plano.

---

## 1. Outras melhorias de baixo esforço

| | Funcionalidade | Porquê | Esforço |
|---|---|---|---|
| 1.1 | **Gerir pessoas da casa**: repor a palavra-passe de outra pessoa e remover/desativar uma conta | Hoje, se alguém se esquece da palavra-passe, só mexendo na base de dados. Não há forma de remover uma conta. | P |
| 1.2 | **"Deitado fora"** como estado de um item (estragou-se, passou o prazo) | Hoje só se pode baixar a quantidade ou apagar: perde-se a informação de desperdício, que alimenta as estatísticas (3.2). | P |
| 1.3 | **Copiar a semana** inteira (ou um dia) para outra semana | Semanas parecidas repetem-se; hoje duplica-se refeição a refeição. | P |
| 1.4 | ~~**Etiqueta para imprimir** num item~~: feito na v1.14.0 (pré-visualização, PNG, impressão em papel e na P15). | Identificar caixas no congelador. | ✓ |
| 1.5 | **Release automática**: criar a tag e a Release do GitHub quando a versão do `package.json` muda no `main` | Hoje a tag é manual; o CHANGELOG já tem tudo o que as notas precisam. | P |
| 1.6 | **Pasta `data` com permissões erradas**: mensagem clara no arranque em vez de erro `EACCES` | É o erro mais comum de quem instala com Docker. | P |
| 1.7 | ~~**Imprimir direto na etiquetadora Marklife P15** por Bluetooth~~: feito na v1.14.0 (Web Bluetooth, protocolo L11 sem dependências). | Imprimir a etiqueta logo a partir do telemóvel. | ✓ |
| 1.8 | ~~**Imprimir pelo Home Assistant**~~: feito na v1.14.0 (`marklife.print` com a imagem da etiqueta; `HA_URL` e `HA_TOKEN`; etiquetadora escolhida em Definições). | Funciona em qualquer dispositivo. | ✓ |
| 1.9 | ~~**Imprimir várias etiquetas de uma vez**~~: feito na v1.14.0 (ao confirmar uma preparação, por local, e ao mover doses). | É quando as caixas vão para o frigorífico ou para o congelador. | ✓ |

## 2. A seguir (valor alto, esforço médio)

| | Funcionalidade | Porquê | Esforço |
|---|---|---|---|
| 2.1 | **Lista de compras**: itens manuais + "falta para a semana" (refeições planeadas sem doses livres, ingredientes de preparações em falta) | A peça que falta para fechar o ciclo planear → comprar → cozinhar → comer. Partilhada, com riscar ao comprar. | M |
| 2.2 | **Sugestões ao planear**: no seletor, destacar o que está há mais tempo ou com prazo a acabar, e um botão "preencher a semana com o que há" | Reduz desperdício e o tempo a planear. | M |
| 2.3 | **Receitas**: dar estrutura às Ideias (ingredientes, doses que rende, passos) e criar uma preparação a partir de uma receita com os ingredientes já ligados ao inventário | Hoje as ideias são texto livre; os ingredientes têm de ser escolhidos à mão em cada preparação. | M |
| 2.4 | **Importar o export JSON** (repor a partir do JSON, não só da base de dados) | O JSON é legível mas não serve para repor; útil para migrar entre instalações. | M |
| 2.5 | **Integração com Home Assistant**: API só de leitura com token (o que há para hoje, o que tirar do congelador, validade a acabar) para sensores, dashboards e automações | Avisos na casa (ecrã, coluna) além das notificações push. | M |
| 2.6 | **Feed iCal** (só leitura) com as refeições e preparações | Ver o plano no calendário do telemóvel ou do computador. | P |

## 3. Mais tarde (ideias)

| | Funcionalidade | Esforço |
|---|---|---|
| 3.1 | **Fotos** nos itens e nas ideias (guardadas em `data/`) | M |
| 3.2 | **Estatísticas**: o que se come mais, desperdício por mês, tempo médio no congelador, consumo por pessoa | M |
| 3.3 | **Unidades além de doses** para ingredientes (g, kg, unidades), sobretudo para preparações | G |
| 3.4 | **Tempo de descongelar por item** (ex.: carne precisa de 24 h, sopa de 6 h) para o aviso "tirar do congelador" sair na hora certa | P |
| 3.5 | **Inglês** (i18n), útil agora que o projeto é público | M |
| 3.6 | ~~**Confirmar consumos offline**~~ — disponível desde a v1.19.0, com sincronização automática e reposição das doses ao voltar ao plano. | ✓ |
| 3.7 | **Histórico geral com opção de desfazer** — alargar o histórico proposto para o stock a outras alterações, como a edição do calendário e das ideias. | M |
| 3.8 | ~~**Código QR** nas etiquetas~~: feito na v1.14.0 (abre o item ao ler com o telemóvel). | ✓ |

---

## 4. Técnico e manutenção

| | Tarefa | Porquê | Esforço |
|---|---|---|---|
| 4.1 | **Dividir `src/routes/+page.svelte`** (≈1700 linhas) em componentes: semana, painel da refeição, painel da preparação, confirmar preparação | Mais fácil de manter e de testar; reduz o risco de regressões nos painéis. | M |
| 4.2 | **Alargar os testes de interface no CI** a preparações divididas por local, arrastar refeições e utilização em ecrãs móveis. | Desde a v1.19.1, o [teste no navegador](tests/browser/offline.cjs) já cobre conflitos, sincronização, consumos e arquivo. | M |
| 4.3 | **ESLint + Prettier** no CI | Estilo consistente para contribuições externas. | P |
| 4.4 | **Dependabot/Renovate** e **CodeQL** | Manter dependências e imagem base atualizadas; análise de segurança automática. | P |
| 4.5 | **`CONTRIBUTING.md`** e modelos de issue/PR | Repositório público. | P |
| 4.6 | **Notificações**: voltar a tentar quando o envio falha (hoje fica registado como enviado e não repete no dia) | Robustez. | P |

## 5. Segurança (identificado na revisão geral, baixo risco)

| | Tarefa | Esforço |
|---|---|---|
| 5.1 | **Foco preso nos painéis** (acessibilidade: o Tab não deve sair do painel aberto) | P |
| 5.2 | **CSRF mais estrito com `ORIGIN` definido** (proteção contra DNS rebinding), sem partir o acesso por IP/`localhost` | P |
| 5.3 | **Push**: aceitar só endpoints de serviços de push conhecidos e não reatribuir uma subscrição a outra pessoa | P |
| 5.4 | **Ver e terminar sessões** abertas noutros dispositivos | P |

---

## Já feito

O que já existe está descrito no [README](README.md) e o histórico completo no [CHANGELOG](CHANGELOG.md).
