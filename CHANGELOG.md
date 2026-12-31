# Changelog

Todas as alterações relevantes deste projeto ficam registadas aqui.
O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-PT/1.1.0/) e o projeto usa [Semantic Versioning](https://semver.org/lang/pt-PT/).

## [1.19.3] - 2026-12-31

### Fixed

- A transferência de doses respeita a ordem das refeições no mesmo dia, procura reservas que caibam e reverte o movimento se agravar um défice.
- As refeições marcadas como não consumidas deixam de ocupar doses ao distribuir uma preparação por vários locais.
- Ao desfazer preparações que partilham um item, a Marmita exige a ordem inversa da produção para preservar as datas de validade.
- Os avisos de refeições por confirmar filtram por pessoa antes de aplicar o limite de 100 entradas.

### Changed

- README principal em inglês e [versão completa em português](README.pt-PT.md). A interface continua em português de Portugal.
- Testes de regressão para transferências, distribuição por locais, reposição de datas e notificações pessoais.

## [1.19.2] - 2026-12-30

### Fixed

- A transferência de ideias para o calendário é atómica e impede a eliminação do original se o destino truncar o texto.
- A gravação online de preparações distingue uma sessão expirada de uma confirmação, permite repetir o envio e protege edições concorrentes.
- A rotação de backups ignora nomes e datas inválidos. A descarga manual envia o ficheiro em fluxo.
- Reservas de ingredientes, descontos parciais, prazos, transferências e anulações passam a ter verificações adicionais. A data de congelação de um novo item coincide com a etiqueta. A duplicação indica o que fica de fora.
- O consumo automático ignora refeições anteriores à ativação antes de limitar os resultados. Ajustes, transferências e produção respeitam o limite de 999 doses e os itens antigos acima do limite continuam editáveis.
- O Home Assistant e o Bluetooth exigem confirmação da impressão. Os painéis mantêm o foco do teclado e as notificações falhadas voltam a ser tentadas por dispositivo.

### Changed

- Migração automática 013 para metadados de anulação e tentativas de envio. Não reconstrói datas ou transferências anteriores à atualização. Recomenda-se uma cópia da base antes de atualizar e reabrir os separadores após a instalação.
- Testes de regressão no servidor, no navegador e com notificações e Bluetooth simulados.

## [1.19.1] - 2026-12-30

### Fixed

- A distribuição de doses segue a mesma ordem no dispositivo e no servidor. Mudar apenas o nome de um item preserva o stock real.
- Descartar o último conflito renova a cópia, mesmo que seja necessário esperar pela rede. As edições feitas durante um envio são sincronizadas antes de confirmar o sucesso.
- O editor explica como reativar itens arquivados antes de alterar consumos e preserva o estado de descongelação de ingredientes repetidos.
- A exportação JSON inclui a distribuição das doses por local. A limpeza de caches limita-se às da Marmita.
- Após falha na consulta ao GitHub, o Android pode voltar a verificar atualizações ao abrir a app passados 15 minutos.

### Changed

- Consulta de revisões em lote e agrupamento de ingredientes e refeições na cópia semanal.
- Testes de sincronização no Chrome em cada execução do workflow Docker.

## [1.19.0] - 2026-12-29

### Added

- Criação, edição e conclusão de preparações sem rede, com reserva de ingredientes e associação a refeições.
- Confirmação de consumos offline e regresso ao plano com reposição das doses descontadas.
- Sincronização automática destas operações com deteção de conflitos e proteção contra descontos repetidos.

## [1.18.0] - 2026-12-29

### Added
- Modo offline com edição de inventário e planeamento de refeições na semana guardada. Os itens criados sem rede ficam logo disponíveis para planear.
- Sincronização automática ao recuperar a ligação e ao reabrir a aplicação. O envio em segundo plano depende do navegador. A fila é guardada por conta, com confirmação antes de descartar alterações.
- Prevenção de duplicados e deteção de conflitos entre dispositivos. O servidor valida o lote completo antes de confirmar alterações.

## [1.17.0] - 2026-12-29

### Added
- Consulta offline da semana, preparações e inventário pesquisável, com adesão por dispositivo.
- Widget Android com as refeições do dia e uma chave de leitura revogável associada à sessão.
- Diagnóstico Android da ligação, tempo de resposta, identificação do servidor e associação do APK.

## [1.16.0] - 2026-12-29

### Added
- Android procura versões estáveis no GitHub ao abrir a app, no máximo uma vez por dia. Podes desativar a consulta, verificar manualmente ou adiar a atualização.
- O botão **Descarregar e atualizar** verifica a integridade, o pacote, a versão e a assinatura do APK antes de abrir o instalador do Android. Quem usa a versão 1.15.1 ou anterior deve instalar o APK 1.16.0 manualmente uma vez.

## [1.15.1] - 2026-12-29

### Changed
- O servidor reconhece a assinatura da app Android oficial por omissão. Quem usa HTTPS já não precisa de configurar `ANDROID_CERT_SHA256` no Docker. Um valor vazio desativa a associação.

## [1.15.0] - 2026-12-04

### Added
- **App Android** (`android/`): uma Trusted Web Activity que abre a Marmita em ecrã inteiro, com ícone próprio, a partir do mesmo servidor. A impressão por Bluetooth e as notificações push funcionam como no Chrome.
  - **Servidor configurável**: na primeira vez, a app pede o endereço e testa-o (`/health`). Para mudar depois, carrega sem soltar no ícone → "Mudar servidor", ou vai a **Definições → App Android** (esta secção só aparece dentro da app).
  - Os links para páginas do mesmo servidor abrem essa página.
- **`/.well-known/assetlinks.json`**, com a variável `ANDROID_CERT_SHA256` (uma ou mais impressões digitais). É o que permite ao Chrome abrir a app sem a barra de endereço. A rota é pública.
- Workflow **Android** no GitHub Actions: constrói o APK em cada alteração de `android/` (de release, assinado, se houver os secrets `ANDROID_KEYSTORE_*`; de debug, se não houver). Mostra a impressão digital SHA-256 no resumo e anexa o APK às Releases das tags `v*`.

## [1.14.3] - 2026-12-01

### Added
- **Definições → Etiquetadora → "Mostrar explicações nas etiquetas"**: desligada, esconde os textos de ajuda das páginas de etiquetas. São eles: como ligar a etiquetadora, o aviso do Brave, a explicação do PNG e da impressão em papel, a legenda da pré-visualização, o "Rodar 180°", o código QR e a etiqueta livre. Os erros e os estados (ex.: "O item não tem data") aparecem sempre. Fica guardado no dispositivo.

## [1.14.2] - 2026-12-01

### Changed
- Etiquetas: **margem nas pontas**, de 4 mm por omissão. A posição ao longo do rolo varia uns milímetros de etiqueta para etiqueta, e o texto, que ia quase até à borda, ficava cortado no início ou no fim. O texto (e o código QR) passa a ficar entre as margens, encolhendo se for preciso.
  - Escolhe-se em "Margem nas pontas" (pequena 2 mm, média 4 mm, grande 6 mm), ao lado do tamanho da etiqueta. Fica guardada no dispositivo.
  - A pré-visualização mostra a zona segura com duas linhas tracejadas.

## [1.14.1] - 2026-12-01

### Fixed
- Etiquetadora por Bluetooth: "Ligar à etiquetadora" ficava sem resposta quando o browser recusava o Bluetooth (ex.: Bluetooth desligado, ou Web Bluetooth desativado, como acontece no **Brave** por omissão). O erro era confundido com "fechou a lista sem escolher". Agora aparece a mensagem com o motivo. No Brave, a página avisa logo e explica como ativar (`brave://flags` → "Web Bluetooth").
- Antes de abrir a lista, verifica se o Bluetooth está disponível no dispositivo.
- Se a etiquetadora não tiver o serviço habitual (FF00), tenta o perfil alternativo usado por alguns modelos Marklife.

### Added
- **Registos no log do servidor** (`docker logs`), com o prefixo `[etiquetas]`:
  - por Bluetooth (o browser envia-os para o servidor): tentativa de ligação (com o browser), ligação feita, erros (com a fase: escolher ou ligar), impressões e falhas;
  - pelo Home Assistant: cada impressão, com o tempo que demorou ou o erro.

## [1.14.0] - 2026-11-24

### Added
- **Etiquetas** para os itens do inventário (botão "🏷 Etiqueta" na página do item). Primeira fase da impressão de etiquetas para a etiquetadora Marklife P15.
  - Nome, data de congelação/entrada ("Cong.", "Feito" ou "Desde", conforme o local), "consumir até" e doses por etiqueta. Cada parte pode ser desligada e o nome pode ser editado só para a etiqueta.
  - Tamanhos dos rolos da P15/P12: 40×12, 30×15, 40×14, 50×15 e 30×12 mm. A pré-visualização tem o tamanho real em pontos (8 por mm, 96 na largura) e é a preto e branco, como sai na etiquetadora.
  - **Descarregar PNG**, para abrir na app da etiquetadora, e **Imprimir** numa impressora normal, com várias cópias ao tamanho real e contorno para recortar.
  - **Imprimir diretamente na etiquetadora Marklife P15** (ou compatível: P12, P7, LP15…) por Bluetooth, a partir do Chrome em Android ou no computador (precisa de HTTPS). Basta ligar a etiquetadora uma vez: a ligação mantém-se ao passar de item para item. Se a etiquetadora se desligar entretanto, a app volta a ligar-se ao imprimir.
    - Escolhe-se o número de cópias, a densidade (clara, normal ou escura) e "Rodar 180°", para quando o texto sai ao contrário. Mostra o progresso da impressão e avisa se a etiquetadora não tiver papel, tiver a tampa aberta ou estiver demasiado quente.
    - O protocolo (L11) está escrito no próprio projeto, a partir do thermoprint e do hass-marklife (MIT), e não acrescenta dependências.
  - **Imprimir através do Home Assistant**, a partir de qualquer dispositivo ou browser, com a integração [Marklife](https://github.com/eigger/hass-marklife) (o HA liga-se à etiquetadora por Bluetooth ou por um proxy ESPHome).
    - Configura-se com `HA_URL` e `HA_TOKEN`. A etiquetadora escolhe-se em **Definições → Etiquetadora**, para toda a casa: o Marmita pergunta ao HA quais existem.
    - A etiqueta vai como imagem (a mesma da pré-visualização). O token fica só no servidor.
    - Com o HA configurado e Bluetooth disponível, a página da etiqueta deixa escolher entre "Home Assistant" e "Bluetooth". A escolha fica guardada no dispositivo.
    - O número de cópias passa a ir até 20.
  - **Etiquetas para as caixas ao confirmar uma preparação**: o painel fica aberto e mostra as etiquetas, uma por dose, já separadas por local (ex.: 3 "Feito …" para o frigorífico e 2 "Cong. …" para o congelador), com o "consumir até" de cada local. O número de etiquetas pode ser mudado; com meias doses, sai uma etiqueta para tudo. Continua disponível no painel de uma preparação já feita.
  - **Etiquetas ao mover doses**: depois de mover doses para outro local (ex.: congelar parte), aparecem logo as etiquetas para essas caixas.
  - O tamanho, as opções e a escolha da etiquetadora são os mesmos em todo o lado (guardados no dispositivo).
  - **Etiquetas de vários itens a partir do inventário**: o botão "🏷 Etiquetas" na lista deixa escolher itens (ou "Todos os visíveis", com os filtros ativos, ex.: Congelador) e imprimir as etiquetas de todos, uma por dose. Serve para etiquetar o que já está guardado.
  - **Bateria e estado da etiquetadora** junto ao nome: por Bluetooth, a bateria é lida ao ligar e depois de imprimir; pelo Home Assistant, vêm dos sensores da integração (bateria, sem papel, tampa aberta, indisponível).
  - **Etiqueta livre** (`/etiquetas`, ligação no fundo do inventário): texto à escolha para frascos e sacos abertos, sobras ou o que não está no inventário, com atalhos ("Aberto hoje", "Até +1 semana"…).
  - **Código QR** opcional na etiqueta, à esquerda do texto: ao ler com a câmara do telemóvel, abre o item no Marmita (endereço curto `/i/<id>`, que pede sessão como as outras páginas). Usa o `ORIGIN`, se estiver definido, para funcionar fora de casa. O gerador de QR está escrito no próprio projeto, sem dependências.
  - O tamanho e as opções ficam guardados no dispositivo.

## [1.13.1] - 2026-11-20

### Changed
- Preparações, "Para quando? → Marcar refeição": escolher **Ambos** põe logo 2 doses (uma por pessoa) e escolher uma pessoa volta a 1. Se a preparação já for para ambos, o formulário abre com 2 doses.

## [1.13.0] - 2026-10-25

### Added
- Definição da casa **"Semana começa à segunda-feira"** (Definições → Refeições da casa). Ligada, a semana vai de segunda a domingo no calendário, no seletor de dias; desligada, continua de domingo a sábado.

### Fixed
- Inventário: ao abrir um item com filtros ativos (ex.: Congelador) e guardar, arquivar ou voltar, a lista abre com os mesmos filtros. O mesmo ao adicionar um item novo a partir da lista filtrada.

## [1.12.0] - 2026-10-25

### Added
- **Preparações divididas por local**: ao confirmar, as doses indicam-se por local (ex.: 3 no frigorífico e 2 no congelador). Fica um item por local com o nome da preparação, ou as doses juntam-se a um item com o mesmo nome nesse local.
  - Sugestão automática: as refeições de "Para quando?" até 3 dias depois de preparar vão para o frigorífico, as restantes para o congelador.
  - As refeições de "Para quando?" ficam com o frigorífico primeiro (as mais próximas) e o congelador depois; essas entram no aviso "Tirar do congelador".
  - "Consumir até" por local: no frigorífico é sugerido +3 dias (editável); no congelador fica em branco.
  - "Desfazer" repõe tudo (retira as doses e apaga os itens criados, se não forem usados).
- **Mover doses para outro local** na página do item (ex.: congelar parte do que está no frigorífico, ou tirar uma dose do congelador para descongelar). Junta-se ao item com o mesmo nome no destino ou cria-o; as refeições planeadas acompanham as doses (as mais próximas para o frigorífico, as mais distantes para o congelador).
- A página do item mostra o local ao lado do nome.

### Changed
- Ao confirmar uma preparação deixa de se escolher "Juntar a…" / "Criar item novo": junta-se automaticamente ao item com o mesmo nome no mesmo local.

## [1.11.0] - 2026-10-25

### Changed
- **Telemóvel: os dias da semana passam a estar lado a lado**, um de cada vez, a deslizar para os lados (vê-se a ponta do dia seguinte). Por cima há um seletor com os 7 dias para saltar diretamente; o dia de hoje fica com contorno e o dia visível fica marcado. Ao abrir a semana atual começa no dia de hoje; noutras semanas, no domingo. A atualização automática e abrir/fechar painéis não mexem na posição.
- Sai o botão "Mostrar dias anteriores": os dias que já passaram estão à esquerda, basta deslizar. No ecrã largo continua a grelha de 7 colunas.

## [1.10.0] - 2026-10-14

### Added
- **Arrastar no computador**: as refeições podem ser arrastadas para outra refeição ou outro dia da semana, e as preparações para outro dia. Com **Ctrl** (ou ⌘/Alt) carregado ao largar, é feita uma cópia em vez de mover. No telemóvel continua a ser pelo painel (Mover / Duplicar).

## [1.9.2] - 2026-10-13

### Changed
- Ao agendar uma preparação, o painel dela abre logo a seguir com **"Para quando?"**, os **ingredientes do inventário** e o resto das opções. Antes o painel fechava e era preciso voltar a abri-la.

## [1.9.1] - 2026-10-12

### Changed
- "Comido" / "Não comido" passa a **"Consumido" / "Não consumido"** (e "Consumida" / "Não consumida" no estado da refeição).
- No painel da refeição, os dois botões ficam sempre visíveis depois de escolher: o escolhido fica marcado (a cheio), tocar no outro muda diretamente e tocar outra vez no escolhido desfaz. Deixa de haver o botão "Desfazer" sozinho.

## [1.9.0] - 2026-10-12

### Added
- **Testes automáticos** (vitest) em `tests/`: contas do stock, preparações e ingredientes, autenticação, validação, datas, notificações push, backups e testes de ponta a ponta contra o servidor de produção. O GitHub Actions corre-os (com `npm run check` e o build) antes de construir a imagem Docker.

### Fixed
- Stock: desfazer uma refeição comida repõe exatamente o que tinha sido descontado. Antes, comer mais doses do que havia e depois desfazer criava doses do nada. O mesmo ao mudar as doses de uma refeição já comida, ao confirmar/desfazer preparações com refeições já comidas e com o mesmo ingrediente duas vezes.
- Desfazer uma preparação apaga o item que ela tinha criado (se nada mais o usar), em vez de deixar um item com 0 doses que se repetia ao confirmar outra vez.
- Desligar as confirmações já não marca como comidas, de uma vez, refeições antigas que tinham ficado por confirmar: só conta a partir desse dia.
- Editar um item do inventário sem mexer na quantidade já não desfaz descontos feitos entretanto (ex.: refeição marcada como comida com o formulário aberto).
- Cópias de segurança são escritas num ficheiro temporário e só depois renomeadas, para uma cópia falhada não ocupar o lugar da do dia.
- Export JSON inclui os ingredientes das preparações e deixa de incluir as chaves privadas das notificações.
- Ao voltar à app (ou na atualização automática de minuto a minuto), os painéis abertos já não perdem o que estava a ser preenchido:
  - "Adicionar" mantém o item escolhido, as doses e o texto;
  - nas preparações, o texto escrito depois de "✓ Guardado" já não é substituído pela versão anterior;
  - em "Preparado — confirmar", a opção escolhida ("Não pôr no inventário", "Criar item novo") já não volta a "Juntar a…".
- Preparações: uma falha a guardar (ex.: apagada noutro telemóvel) já não aparece como "✓ Guardado"; o que estiver por guardar é gravado ao mudar de app ou fechar a PWA.
- Uma ação sobre algo apagado noutro telemóvel mostra um aviso e volta à semana, em vez de uma página de erro.
- Ideias: "Planear" usa (e guarda) o título e o texto como estão no ecrã, mesmo sem carregar em "Guardar".
- Depois de "Usar" um ingrediente (e noutros subformulários do painel), o formulário fica limpo e fechado, evitando adicioná-lo duas vezes.
- Seletor de itens: o item escolhido continua visível ao pesquisar ou filtrar por local (antes deixava de ser enviado).
- Ingredientes sem doses livres aparecem como "nenhuma livre" em vez de um número negativo; "browser" passa a "navegador".

### Security
- Login: o `next` com `\` (ex.: `/\site.com`) já não permite redirecionar para outro site.
- Limite de tentativas de login contado antes de verificar a palavra-passe (pedidos em paralelo não o contornam); o limite por conta passa a 50, para não ser fácil bloquear a conta de outra pessoa.
- Subscrições push com chaves inválidas são rejeitadas; criar a mesma conta duas vezes ao mesmo tempo dá erro de validação em vez de erro 500.
- Terminar sessão apaga o cookie também em `http://IP`; remover um ingrediente valida a preparação a que pertence; ações sobre itens e ideias inexistentes respondem 404.

## [1.8.0] - 2026-10-12

### Added
- **Ideias → calendário**: botão "📅 Planear" na ideia para a levar para o calendário como **refeição** (dia, refeição e pessoa) ou como **preparação**, num ou em vários dias. Por omissão é copiada; com "Tirar das ideias" é movida (a ideia é apagada e abre-se a semana de destino). O texto da ideia passa para as notas.

### Changed
- A categoria "Massa/Arroz" passa a chamar-se **"Acompanhamento"**.

## [1.7.1] - 2026-10-12

### Changed
- No telemóvel, a semana atual começa no dia de hoje: os dias que já passaram ficam escondidos atrás do botão "Mostrar dias anteriores". No ecrã largo continua a grelha completa.

## [1.7.0] - 2026-10-12

### Added
- **Filtros por local** (Congelador / Frigorífico / Despensa) no seletor de itens ao adicionar uma refeição.
- **Preparações: "Para quando?"**: marca diretamente no painel da preparação as refeições em que vai ser comida (dia, refeição, pessoa e doses). Até a preparação ser confirmada, essas refeições aparecem a cinzento no calendário. Ao confirmar, as doses propostas são a soma dessas refeições.
- **Preparações: ingredientes do inventário**: escolhe itens do inventário (ex.: couscous congelado) que a preparação vai usar.
  - As doses ficam reservadas e contam como planeadas.
  - Se estiverem no congelador, aparecem no aviso e na notificação "Tirar do congelador" na véspera.
  - São descontadas ao confirmar a preparação, e "Desfazer" repõe-nas.
- Ao confirmar uma preparação há a opção **"Não pôr no inventário"** (só desconta os ingredientes).
- Definição da casa **"Confirmar o que foi comido"**. Desligada, deixa de haver "Por confirmar": as refeições contam automaticamente como comidas quando passa a hora e saem do stock.

### Changed
- **Novo item** no inventário com filtros ativos: o local e a categoria vêm já escolhidos.
- O seletor de refeições mostra só preparações de hoje até ao dia da refeição, numa secção própria "🍳 Por preparar".

## [1.6.0] - 2026-10-11

### Added
- **Meias doses**: as doses das refeições, o stock dos itens e as doses das preparações aceitam decimais (ex.: `0,5`), com vírgula ou ponto. Os números aparecem no formato português ("0,5 dose").
- **Duplicar** uma refeição ou uma preparação para um ou vários dias desta semana ou da seguinte. Nas refeições também se escolhe a refeição de destino.

### Changed
- **Preparações**: ao abrir, os campos (nome, pessoa, dia e notas) ficam logo editáveis e gravam sozinhos ao mudar e ao fechar o painel. Deixou de haver o botão "Editar".
- O campo de notas das preparações é maior (área de texto, até 2000 caracteres).

## [1.5.0] - 2026-10-11

### Added
- **Notificações push** no telemóvel e no computador, mesmo com a app fechada. Ativam-se em Definições → Notificações, em cada dispositivo, e há um botão "Enviar teste". Há quatro tipos, cada um com a sua hora, ajustável por pessoa:
  - 🧊 **Tirar do congelador**: refeições de amanhã que vêm do congelador (21:00).
  - 🍳 **Preparações de amanhã** (21:00).
  - ✓ **Por confirmar**: refeições de hoje ou anteriores ainda por marcar (22:30).
  - ⏳ **Validade a acabar**: itens a consumir até hoje ou amanhã (10:00).
- Cada pessoa recebe só o que lhe diz respeito, mais o que é para "Ambos". Cada notificação sai no máximo uma vez por dia e só se houver alguma coisa para dizer.
- Web Push implementado sem dependências (cifra RFC 8291 e VAPID com `node:crypto`). As chaves VAPID são geradas no primeiro arranque e guardadas na base de dados. A variável `VAPID_SUBJECT` é opcional.

## [1.4.0] - 2026-10-11

### Added
- **Aviso "Tirar do congelador"** no topo da semana, com as refeições de hoje e de amanhã que vêm do congelador. O botão "Já tirei" esconde o aviso, e o mesmo se pode marcar ou desfazer no painel da refeição.
- **Planear com preparações por fazer**: ao adicionar uma refeição, o seletor mostra as preparações agendadas nos 7 dias anteriores (🍳). A refeição fica ligada à preparação e, quando esta é confirmada como "Preparado", passa a usar o item criado e a contar no inventário, incluindo as doses já comidas. "Desfazer" na preparação desliga-as outra vez.
- **Backups automáticos**: uma cópia diária da base de dados em `data/backups/`, guardando as últimas 14 (configurável com `BACKUP_KEEP`; `0` desliga).
- Botão **"Descarregar base de dados"** em Definições: devolve uma cópia completa e consistente, que serve para repor `data/marmita.db`.

## [1.3.0] - 2026-10-13

### Added
- **Preparações** no calendário: em cada dia agenda-se o que vai ser cozinhado (ex.: "Caril"), para quem e com uma nota. Ao confirmar "Preparado", as doses entram no inventário, num item novo ou somadas a um item existente com o mesmo nome. A confirmação pode ser desfeita.
- Separador **Ideias** (ícone de lâmpada): bloco de notas partilhado para receitas e ideias, com pesquisa.
- Definição da casa **Lanche da manhã** (em Definições, guardada no servidor). Desligada, fica só o lanche da tarde, com o nome "Lanche". Se uma semana já tiver entradas no lanche da manhã, essas continuam visíveis.
- O painel de uma refeição mostra as **notas do item** do inventário, além da nota da própria refeição.
- O export JSON inclui também as preparações, as ideias e as definições.

### Changed
- No calendário, as refeições mostram apenas o nome (o "×2" das doses só aparece ao abrir a refeição).

### Fixed
- No telemóvel, o teclado já não tapa o botão "Adicionar" dos painéis. O painel ajusta-se à área visível acima do teclado, o botão fica fixo no fundo do painel e o campo em foco é trazido à vista.

## [1.2.0] - 2026-10-11

### Added
- Novas refeições no calendário: pequeno-almoço, lanche da manhã e lanche da tarde, além do almoço e do jantar. Também passam a "Por confirmar" depois das 11h, das 12h e das 18h, respetivamente.
- Novas categorias no inventário: Pequeno-almoço e Lanche.
- Cada refeição planeada é atribuída a uma pessoa da casa (ou a ambas), escolhida ao agendar e editável depois.
- Cada pessoa tem uma cor, que se escolhe em Definições. As refeições aparecem no calendário com a cor da pessoa e há uma legenda no topo da semana.
- Variável `ALLOWED_ORIGINS` (opcional) para aceitar formulários de outros endereços.

### Changed
- A semana começa ao domingo (domingo a sábado).
- O `ORIGIN` passa a ser opcional.

### Fixed
- Já é possível criar conta e entrar através de `http://localhost:4004` ou do IP da rede, mesmo com o `ORIGIN` definido para o domínio HTTPS. Antes, os formulários falhavam com 403. A proteção CSRF passou a aceitar o endereço por onde a app é acedida.
- O cookie de sessão só é marcado `secure` quando o browser está mesmo a usar HTTPS.

## [1.1.0] - 2026-10-11

### Added
- Versão da app visível no rodapé de todas as páginas e nos ecrãs de login e de configuração inicial.
- `CHANGELOG.md` e secção "Versões" no README.
- O workflow do Docker publica também a imagem com a tag da versão do `package.json` (ex.: `1.1.0`) em cada merge para o `main`.

### Changed
- A porta por omissão passa de `3000` para `4004` (Dockerfile, `docker-compose.yml`, `npm run dev`, `npm run preview` e `npm start`). Quem já usa a app deve atualizar o mapeamento de portas e o reverse proxy.
- O healthcheck do Docker usa a variável `PORT`.

## [1.0.0] - 2026-10-11

### Added
- Inventário: criar, editar, arquivar e apagar itens, com stock, doses planeadas e livres, pesquisa, filtros, botões +/− e indicadores de validade e antiguidade.
- Calendário semanal (segunda a domingo) com almoço e jantar, várias entradas por refeição, itens do inventário ou texto livre, editar, mover e remover.
- Consumo: comido, não comido e desfazer, com acerto do stock em transação; banner "Por confirmar".
- Contas com utilizador e palavra-passe, configuração inicial em `/setup`, sessões de 1 ano e limite de tentativas de login.
- PWA: manifest, ícones, service worker com página offline, tema claro e escuro e atualização automática dos dados.
- Export JSON em Definições.
- Imagem Docker publicada no GHCR pelo GitHub Actions.
