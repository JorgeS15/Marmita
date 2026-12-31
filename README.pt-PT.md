# Marmita

[English](README.md) · **Português (Portugal)**

A Marmita ajuda a planear as refeições da casa e a saber quantas doses há no congelador, no frigorífico e na despensa. Toda a família partilha o mesmo inventário e calendário semanal. Cada pessoa tem a sua conta.

A aplicação está em português de Portugal e corre no teu servidor Docker. Podes usá-la no navegador, instalá-la como PWA ou usar a app Android.

**[Instalar com Docker](#instalação-com-docker-compose)** · **[App Android](#app-android)** · **[Modo offline](#modo-offline)** · **[Atualizar](#atualizar)** · **[Histórico de versões](CHANGELOG.md)**

## Versão 1.19.3

[Release no GitHub](https://github.com/JorgeS15/Marmita/releases/tag/v1.19.3) · [Notas da versão](CHANGELOG.md#1193---2026-12-31) · [Descarregar o APK assinado](https://github.com/JorgeS15/Marmita/releases/download/v1.19.3/marmita-1.19.3-release.apk) · [Imagem Docker](https://github.com/JorgeS15/Marmita/pkgs/container/marmita)

Esta versão corrige a distribuição das doses quando há refeições não consumidas, o movimento de reservas entre locais e os avisos de refeições por confirmar. Se várias preparações acrescentaram doses ao mesmo item, desfaz primeiro a mais recente para preservar os prazos de validade.

<img width="1279" height="911" alt="Interface da Marmita" src="https://github.com/user-attachments/assets/5cc006cd-7a85-4edc-a3d3-d123dfb27af4" />

## Funcionalidades

- **Inventário**: nome, categoria, local (congelador, frigorífico ou despensa), doses, data de congelação, "consumir até" e notas. Cada item mostra `stock · planeadas · livres` e avisa quando está a acabar o prazo ou está há mais de 3 meses no congelador.
  - Aceita meias doses (ex.: `0,5`).
  - Permite **mover doses** de um local para outro, por exemplo para congelar parte do que está no frigorífico ou para descongelar uma dose.
  - A pesquisa e os filtros mantêm-se ao abrir um item e voltar à lista.
  - **Etiquetas** para as caixas: nome, data de congelação, "consumir até" e doses, nos tamanhos da etiquetadora Marklife P15. Imprime diretamente na etiquetadora por **Bluetooth** (Chrome em Android ou no computador, por HTTPS) ou através do **Home Assistant**, a partir de qualquer dispositivo (ver [Etiquetas pelo Home Assistant](#etiquetas-pelo-home-assistant)). Ao confirmar uma preparação ou mover doses, aparecem logo as etiquetas para as caixas (uma por dose, por local). Na lista do inventário dá para escolher vários itens (ex.: todo o congelador) e imprimir as etiquetas de uma vez. Há também uma **etiqueta livre**, com texto à escolha (ex.: "Aberto 26/11" num frasco). Opcionalmente, a etiqueta leva um código QR que abre o item ao ser lido com o telemóvel. Também dá para descarregar em PNG ou imprimir numa impressora normal.
- **Semana**: de domingo a sábado ou de segunda a domingo (definição da casa). Tem pequeno-almoço, lanche da manhã (opcional), almoço, lanche da tarde e jantar.
  - Cada refeição pode ter várias entradas, vindas do inventário ou em texto livre.
  - Cada entrada é atribuída a uma pessoa da casa ou a todas, e cada pessoa tem a sua cor.
  - As entradas podem ser duplicadas para outros dias ou movidas. No computador também se arrastam com o rato; com Ctrl, arrastar copia.
  - No telemóvel os dias aparecem lado a lado, a deslizar, com um seletor dos 7 dias. A semana atual abre no dia de hoje.
- **Preparações** (o que vai ser cozinhado em cada dia):
  - **Para quando?**: as refeições em que a preparação vai ser comida. Aparecem a cinzento no calendário até ela estar feita.
  - **Ingredientes do inventário**: ficam reservados e são descontados quando a preparação é confirmada.
  - **Confirmar**: as doses entram no inventário, divididas por local se for preciso (ex.: 3 no frigorífico e 2 no congelador). Ao desfazer, a Marmita verifica se ainda consegue retirar as doses dos destinos originais. Uma transferência pode impedir a anulação. Quando há várias preparações para o mesmo item, desfaz primeiro a mais recente.
- **Consumo**: "Consumido" desconta o stock e "Não consumido" liberta a dose. As refeições que já passaram aparecem em **Por confirmar**. As confirmações podem ser desligadas: nesse caso, as refeições contam como consumidas quando passa a hora.
- **Tirar do congelador**: na véspera e no próprio dia, um aviso lista o que tem de sair do congelador, incluindo os ingredientes das preparações.
- **Ideias**: bloco de notas partilhado para receitas e ideias. Uma ideia pode ser copiada ou movida para o calendário. Se exceder os limites do destino, usa **Copiar** para conservar o original e levar um resumo para o calendário.
- **Notificações push** (opcionais, por pessoa e por dispositivo): tirar do congelador, preparações do dia seguinte, refeições por confirmar e validade a acabar. Cada pessoa escolhe as horas.
- **Contas**: utilizador e palavra-passe. Todas as pessoas veem e editam os mesmos dados.
- **Cópias de segurança** diárias automáticas, descarga da base de dados e exportação em JSON.
- **Modo offline** para editar o inventário, planear refeições, concluir preparações e confirmar consumos. As alterações sincronizam quando a ligação regressa.
- **App Android** com widget das refeições de hoje, diagnóstico de ligação e atualizações pelo GitHub.
- **PWA** instalável, com tema claro e escuro.

O que está planeado a seguir está no [ROADMAP](ROADMAP.md).

Stack: SvelteKit 2 + Svelte 5, `@sveltejs/adapter-node` e SQLite através do módulo nativo `node:sqlite` (Node 24). Não há dependências de runtime: a imagem leva apenas `build/` e `package.json`.

---

## Instalação com Docker Compose

A imagem está disponível para `linux/amd64` e `linux/arm64`. Para usar a imagem publicada, guarda o exemplo abaixo como `compose.yaml` numa pasta nova. Substitui o exemplo de `ORIGIN` pelo endereço público da Marmita ou remove essa linha se estiveres a testar na rede local.

```yaml
services:
  marmita:
    image: ghcr.io/jorges15/marmita:latest
    container_name: marmita
    restart: unless-stopped
    ports:
      - "4004:4004"
    environment:
      ORIGIN: https://marmita.exemplo.pt   # URL pública (opcional)
      TZ: Europe/Lisbon
    volumes:
      - ./data:/data
```

```sh
mkdir -p data
sudo chown 1000:1000 data
docker compose up -d
```

Estes comandos pressupõem um servidor Linux. Abre [http://localhost:4004](http://localhost:4004) no próprio servidor ou usa o endereço do servidor na tua rede. Para o modo offline no telemóvel, configura [HTTPS](#reverse-proxy-https).

Para fixar a versão, usa `ghcr.io/jorges15/marmita:1.19.3` em vez de `latest`. Se preferires compilar a partir do código, o [docker-compose.yml do repositório](docker-compose.yml) já inclui `build: .`. Nesse caso, executa `docker compose up -d --build` na pasta do projeto.

No primeiro acesso aparece o ecrã **Setup** para criar a primeira conta. As outras pessoas adicionam-se depois em **Definições → Pessoas da casa**.

> Se o Docker criar a pasta `./data` como root, o container não consegue escrever nela: corre `sudo chown 1000:1000 data` e volta a arrancar.

### Variáveis de ambiente

| Variável | Por omissão | Descrição |
|---|---|---|
| `ORIGIN` | — | URL pública da app (ex.: `https://marmita.exemplo.pt`). Opcional: a app aceita formulários vindos do mesmo endereço por onde é acedida (domínio, `localhost` ou IP). |
| `ALLOWED_ORIGINS` | — | Opcional. Outros endereços aceites como origem dos formulários, separados por vírgulas (ex.: `https://outro.exemplo.pt`). |
| `PORT` | `4004` | Porta HTTP. |
| `DATA_DIR` | `/data` | Pasta onde fica a base de dados `marmita.db`. |
| `TZ` | `Europe/Lisbon` | Fuso horário usado para "hoje", para "por confirmar" e para as horas das notificações. |
| `BACKUP_KEEP` | `14` | Número de cópias diárias da base de dados guardadas em `data/backups/` (`0` desliga). |
| `VAPID_SUBJECT` | `ORIGIN` (ou `mailto:marmita@example.com`) | Opcional. Contacto enviado aos serviços de push (Google, Apple, Mozilla). |
| `HA_URL` | — | Opcional. Endereço do Home Assistant visto pelo servidor do Marmita (ex.: `http://homeassistant.local:8123`), para imprimir etiquetas através do HA. |
| `ANDROID_PACKAGE` | `io.github.jorges15.marmita` | Identificador da app para a associação ao domínio. Só precisas de o alterar se usares um pacote próprio. |
| `ANDROID_CERT_SHA256` | Certificado oficial | Opcional. Substitui o certificado da [app Android](#app-android) por uma ou mais impressões digitais SHA-256 separadas por vírgulas. Um valor vazio desativa a associação. |
| `HA_TOKEN` | — | Opcional. Token de acesso de longa duração do HA (Perfil → Segurança). Fica só no servidor: não vai para o browser, para as cópias de segurança nem para o export. |

A proteção CSRF aceita pedidos cuja origem coincide com o host do pedido (`Host` ou `X-Forwarded-Host`), com o `ORIGIN` ou com o `ALLOWED_ORIGINS`. Pedidos de outros sites são rejeitados com 403. Por isso a mesma instalação funciona em `https://marmita.exemplo.pt`, `http://localhost:4004` e `http://192.168.1.x:4004`.

### Etiquetas pelo Home Assistant

1. No HA, instala a integração [Marklife](https://github.com/eigger/hass-marklife) (HACS → Marklife) e confirma que a etiquetadora aparece em **Definições → Dispositivos e serviços**, por um adaptador Bluetooth ou por um proxy Bluetooth ESPHome.
2. Cria um token de acesso de longa duração no HA (**Perfil → Segurança**).
3. Define `HA_URL` e `HA_TOKEN` no `docker-compose.yml` e reinicia o Marmita. O container tem de conseguir chegar ao HA.
4. No Marmita, em **Definições → Etiquetadora**, escolhe a etiquetadora.

A etiqueta é desenhada no browser e enviada ao HA como imagem, por isso sai igual à pré-visualização e à impressão por Bluetooth direto.

Para perceber um problema com a etiquetadora, vê o log do container (`docker logs marmita`): as linhas `[etiquetas]` mostram as ligações por Bluetooth (com o browser e o erro, se houver) e as impressões, tanto por Bluetooth como pelo HA. No **Brave**, o Bluetooth para sites vem desligado: ativa-o em `brave://flags` ("Web Bluetooth") ou usa o Chrome.

### Definições da casa

Em **Definições → Refeições da casa**, para todas as pessoas e dispositivos:

- **Semana começa à segunda-feira**: desligada, a semana vai de domingo a sábado.
- **Lanche da manhã**: desligado, fica só o lanche da tarde, com o nome "Lanche".
- **Confirmar o que foi consumido**: desligada, as refeições que já passaram contam como consumidas e saem do stock sozinhas.

### Reverse proxy (HTTPS)

A PWA só é instalável por HTTPS, e as notificações também precisam de HTTPS. Exemplos:

**Caddy**

```
marmita.exemplo.pt {
    reverse_proxy marmita:4004
}
```

**nginx**

```nginx
server {
    listen 443 ssl;
    server_name marmita.exemplo.pt;
    # ssl_certificate ...; ssl_certificate_key ...;

    location / {
        proxy_pass http://127.0.0.1:4004;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

Para que o limite de tentativas de login conte o IP real atrás do proxy, define `ADDRESS_HEADER=X-Forwarded-For` e `XFF_DEPTH=1`.

### Instalar no telemóvel

- **Android (Chrome)**: abrir o endereço e escolher **Instalar app** no menu.
- **iOS (Safari)**: Partilhar → **Adicionar ao ecrã principal**.
- **Android (app)**: ver [App Android](#app-android).

### App Android

1. Descarrega o ficheiro `marmita-…-release.apk` da [última versão estável](https://github.com/JorgeS15/Marmita/releases/latest) e instala-o no Android.
2. Abre a app e introduz o endereço do teu servidor, por exemplo `https://marmita.exemplo.pt`.
3. Inicia sessão e, se quiseres trabalhar sem rede, ativa o [modo offline](#modo-offline) neste dispositivo.

A app usa uma **Trusted Web Activity** para abrir a Marmita no navegador compatível do Android. Partilha a sessão e a cópia offline com esse navegador. O APK oficial já é reconhecido pelo servidor. Só precisas de configurar a assinatura se compilares o teu próprio APK.

#### Widget e diagnóstico

- **Widget Android** — Adiciona **Marmita · Refeições de hoje** ao ecrã inicial. Em **Definições → Widget Android**, gera e copia a chave. Abre a configuração do widget, confirma o servidor HTTPS guardado e cola a chave. A chave permite apenas ler as refeições de hoje. Gerar outra, revogar ou terminar a sessão invalida-a. A app pede atualizações a cada 30 minutos, sujeitas à gestão de bateria do Android. Toca em ↻ para atualizar. Sem rede, mantém a última leitura datada. A chave e os dados ficam fora das cópias de segurança Android.
- **Diagnóstico** — Carrega sem soltar no ícone → **Mudar servidor → Diagnosticar ligação**. Podes testar um endereço sem o guardar. O teste verifica a resposta de `/health` e, com HTTPS, compara a assinatura instalada com `/.well-known/assetlinks.json`. A decisão final de esconder a barra é do navegador.

- **Servidor configurável**: na primeira vez, a app pede o endereço (ex.: `https://marmita.exemplo.pt` ou `http://192.168.1.10:4004`) e testa-o com `/health`. Para mudar o endereço depois:
  - carrega sem soltar no ícone → **Mudar servidor**;
  - ou, dentro da app, **Definições → App Android → Mudar servidor**.
- **Ecrã inteiro**: usa **HTTPS** e garante que `/.well-known/assetlinks.json` está acessível sem autenticação. Desde a versão 1.15.1, o servidor publica a impressão digital do APK oficial por omissão. Não precisas de configurar o Docker. Com HTTP, a barra do Chrome continua visível.
- **Assinatura própria**: define `ANDROID_CERT_SHA256` com a impressão digital do teu certificado. Se alterares o identificador da app, define também `ANDROID_PACKAGE`. Outros pacotes não herdam o certificado oficial. Para desativar a associação, usa `ANDROID_CERT_SHA256: ""` no Compose.
- **Verificação**: o servidor deve devolver HTTP 200, o cabeçalho `X-Marmita-Health: 1` e o texto exato `ok` em `/health`, sem redirecionamentos. Em servidores antigos, confirma o endereço antes de escolher **Guardar mesmo assim**.
- **Obter o APK**: o workflow `Android` guarda o APK nos artefactos e mostra a impressão digital SHA-256 no resumo. Nas tags `v*`, exige a assinatura de release. Se faltar a chave, o workflow falha sem publicar o APK. Nos PRs e na `main` sem chave, gera um APK de debug para testes.

#### Atualizar a app

Desde a versão 1.16.0, a app pode procurar atualizações no GitHub quando a abres pelo ícone. A consulta ao GitHub não inclui o endereço do teu servidor. Após uma consulta bem-sucedida, a próxima verificação automática ocorre numa abertura passadas pelo menos 24 horas.

Se a consulta falhar ou demorar mais de 2,5 segundos, a Marmita abre normalmente. A partir da versão 1.19.1, pode voltar a tentar numa abertura após 15 minutos.

Para verificar manualmente ou desativar a consulta diária, carrega sem soltar no ícone → **Atualizações**. Também podes usar **Definições → App Android → Verificar atualizações da app** com o servidor 1.16.0 ou posterior.

Escolhe **Descarregar e atualizar**. Se o Android pedir, autoriza a instalação a partir da Marmita e volta à app. A Marmita verifica o SHA-256 publicado pelo GitHub, a versão, o identificador e a assinatura antes de abrir o instalador. Confirma a instalação no Android. Uma compilação de debug ou assinada com outra chave não pode ser atualizada pelo APK oficial. O servidor Docker atualiza-se em separado.

#### Compilar e assinar

Assinatura (uma vez): sem chave própria, o CI produz um APK de debug, com uma assinatura diferente em cada build. Para uma assinatura estável, que é o que permite o ecrã inteiro e as atualizações por cima, cria uma chave e guarda-a nos secrets do repositório:

```sh
keytool -genkeypair -v -keystore marmita.jks -alias marmita -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 marmita.jks   # → secret ANDROID_KEYSTORE
```

Em **Settings → Secrets and variables → Actions**, cria `ANDROID_KEYSTORE` (ficheiro em Base64) e `ANDROID_KEYSTORE_PASSWORD`. O workflow também aceita o nome anterior `ANDROID_KEYSTORE_BASE64`. Só precisas de `ANDROID_KEY_ALIAS` se o alias for diferente de `marmita`, e de `ANDROID_KEY_PASSWORD` se a chave tiver uma palavra-passe diferente da do ficheiro. Guarda uma cópia segura do `marmita.jks` para assinar as atualizações.

Para compilar localmente, usa o Android Studio (abrir `android/`) ou `gradle assembleDebug` dentro de `android/`, com o Android SDK instalado.

### Modo offline

O modo offline funciona no navegador, na PWA e na app Android. Ativa-o em cada dispositivo pessoal onde pretendes guardar uma cópia.

1. Com ligação HTTPS, abre **Definições → Modo offline → Ativar neste dispositivo**. Se já estiver ativo, escolhe **Atualizar cópia**.
2. Toca em **Abrir modo offline** e confirma a data da última cópia antes de sair de casa.
3. Sem rede, abre a Marmita ou escolhe **Modo offline** no aviso. Faz as alterações nesse ecrã. Os formulários normais precisam de ligação.

| Área | O que podes fazer sem rede |
|---|---|
| Inventário | Criar e editar itens, ajustar doses e datas, arquivar itens sem reservas. As notas existentes ficam no servidor. |
| Semana | Planear nos sete dias guardados, com texto livre, itens ou preparações. Podes mudar a pessoa, as doses, o dia e a refeição. Para trocar o item associado, retira a entrada e volta a planear. |
| Preparações | Criar e editar preparações, ajustar ingredientes e remover preparações planeadas sem refeições associadas. Ao concluir, guarda as doses num único local ou escolhe não criar stock. |
| Preparações concluídas | Corrigir o nome, a data, a pessoa e as notas. Para dividir a produção por vários locais ou desfazer a conclusão, usa a versão online. |
| Consumos | Escolher **Consumida**, **Não consumida** ou **Voltar ao plano**. A reposição devolve apenas as doses descontadas. Se o item estiver arquivado, reativa-o online e atualiza a cópia. |

#### Sincronização e conflitos

O contador **Por enviar** indica quantas alterações aguardam confirmação. A Marmita tenta enviá-las ao recuperar a ligação, periodicamente enquanto está aberta e ao reabrir. Se o navegador suportar Background Sync, também pode enviar com a app fechada. Para forçar uma tentativa, escolhe **Sincronizar** no editor offline. A fila suporta até 500 operações, com um limite de 480 000 bytes.

Se outro dispositivo tiver alterado os mesmos dados, a Marmita suspende o lote inteiro. Abre **Resolver** e lê o aviso. Quando houver duas versões disponíveis, compara-as antes de escolher qual manter. Descartar uma alteração pode remover as que dependem dela. Ao descartar a última, a Marmita pede uma cópia atualizada. Se aparecer **Atualização da cópia pendente**, volta a ligar-te antes de confiar nas quantidades apresentadas.

> **Antes de apagar dados ou terminar sessão**, confirma que aparece **Sem alterações pendentes**. A cópia e a fila ficam no navegador, em IndexedDB. Se a sessão expirar, volta a entrar na mesma conta para recuperar a fila. Terminar sessão ou desativar o modo offline apaga a cópia ativa, com confirmação se houver alterações pendentes. Uma revogação remota não apaga uma cópia num dispositivo desligado.

### Notificações

Em **Definições → Notificações**, cada pessoa ativa as notificações em cada um dos seus dispositivos e escolhe que tipos quer receber e a que horas.

- **Android (Chrome)** e **computador**: funcionam no navegador ou com a app instalada.
- **iPhone/iPad**: só a partir do iOS 16.4 e com a app **adicionada ao ecrã principal**.
- É preciso HTTPS (o reverse proxy) e o servidor tem de conseguir aceder à internet (`fcm.googleapis.com`, `web.push.apple.com`, etc.).
- O servidor verifica as notificações a cada minuto, no fuso definido em `TZ`. As chaves VAPID são geradas no primeiro arranque e guardadas na base de dados.

### Cópias de segurança

O servidor guarda os dados sincronizados em `data/marmita.db`. As alterações ainda por enviar só existem no dispositivo onde foram feitas.

- **Automáticas**: a app faz uma cópia por dia em `data/backups/marmita-AAAA-MM-DD.db` e guarda as últimas 14 (`BACKUP_KEEP`).
- **Manual**: em **Definições → Dados → Descarregar base de dados** obténs uma cópia completa e consistente, feita na hora.
- **Exportar JSON** (no mesmo sítio) inclui os dados legíveis e a distribuição das doses por local em `prep_outputs`. Para repor a instalação, usa uma cópia da base de dados.

Para **repor** uma cópia, adapta a data do exemplo e executa os comandos na pasta do Compose. Guarda os ficheiros atuais juntos para poderes voltar atrás se necessário.

```sh
set -eu
backup=data/backups/marmita-2026-10-11.db
test -s "$backup"
docker compose stop marmita
anterior=$(mktemp -d ./data/antes-de-repor.XXXXXX)
for f in data/marmita.db data/marmita.db-wal data/marmita.db-shm; do
  if [ -f "$f" ]; then mv "$f" "$anterior/"; fi
done
cp "$backup" data/marmita.db
sudo chown 1000:1000 data/marmita.db
docker compose start marmita
```

Para levar as cópias para fora do servidor, basta copiar a pasta `data/backups/` (por exemplo, com `rsync` ou com o Syncthing).

### Atualizar

**Servidor Docker** — Antes de atualizar, sincroniza os dispositivos e guarda uma [cópia de segurança](#cópias-de-segurança). Se usas uma versão fixa, altera a tag no Compose para a versão pretendida. Com a imagem publicada, executa na pasta do ficheiro Compose os seguintes comandos.

```sh
docker compose pull marmita
docker compose up -d marmita
docker compose ps marmita
```

Se compilas a partir do código, atualiza primeiro o código e executa `docker compose up -d --build marmita`. As migrações da base de dados são automáticas. Confirma a versão no rodapé da Marmita.

**Android e modo offline** — [Atualiza o APK](#atualizar-a-app) separadamente. Depois de atualizar o servidor, abre a Marmita com ligação e escolhe **Definições → Modo offline → Atualizar cópia** em cada dispositivo com o modo offline ativo.

Ao atualizar para a 1.19.3, mantém a configuração do Docker e volta a abrir os separadores antigos. A versão 1.19.3 usa o mesmo esquema de base de dados da 1.19.2. Se já tinhas detetado diferenças de stock, confere as quantidades no inventário. A atualização preserva os valores existentes.

---

## Imagem Docker (GitHub Actions)

O workflow [`.github/workflows/docker.yml`](.github/workflows/docker.yml):

- em cada pull request e em cada push, corre primeiro os testes (`npm run check`, `npm run build`, `npm test` e `node tests/browser/offline.cjs` no Chrome); a imagem só é construída se passarem;
- em cada **pull request** para o `main`, faz o build da imagem (amd64) só para validar, sem a publicar;
- em cada **push/merge para o `main`**, faz o build para `linux/amd64` e `linux/arm64` e publica `ghcr.io/jorges15/marmita` com as tags `latest`, a versão do `package.json` (ex.: `1.19.3`) e `sha-<commit>`;
- em cada **tag `v*`** (ex.: `v1.19.3`), publica também as tags `1.19.3` e `1.19`.

Não é preciso configurar segredos, porque o workflow usa o `GITHUB_TOKEN`. Num fork, a imagem é publicada em `ghcr.io/<utilizador>/marmita`. Da primeira vez que é publicada, o pacote no GHCR pode ficar privado: para fazer `docker pull` sem autenticação, torna-o público em *GitHub → Packages → marmita → Package settings → Change visibility*.

---

## Versões

O projeto segue [Semantic Versioning](https://semver.org/lang/pt-PT/). A versão está em `package.json` e as alterações estão registadas em [`CHANGELOG.md`](CHANGELOG.md). Cada alteração ao código deve incluir:

1. o incremento da versão em `package.json` (`PATCH` para correções, `MINOR` para funcionalidades novas, `MAJOR` para alterações incompatíveis);
2. uma entrada nova no topo do `CHANGELOG.md`, no formato [Keep a Changelog](https://keepachangelog.com/pt-PT/1.1.0/).

A versão aparece no rodapé de todas as páginas da app, no login e em Definições.

---

## Desenvolvimento

Requer Node.js ≥ 22.13 (recomendado: 24).

```sh
npm ci
npm run dev        # http://localhost:4004 (dados em ./data)
npm run check      # verificação de tipos (JSDoc) com svelte-check
npm run build && npm start   # http://localhost:4004
npm run build && npm test    # testes Vitest
node tests/browser/offline.cjs  # após o build, com Edge no Windows ou Chrome nos restantes sistemas
```

Os testes ficam em `tests/`. Os que usam o servidor criam bases de dados temporárias.

- `offline-plan` verifica as reservas, o desconto parcial e a ordem de consumo das doses.
- `browser/offline.cjs` simula a perda de rede, conflitos, alterações durante a sincronização, consumos e arquivo. Usa o Playwright Core e um navegador instalado na máquina.

- `plan`, `preparations`, `items`: contas do stock (planear, consumir, meias doses, duplicar, preparações divididas por local, ingredientes, mover doses, desfazer);
- `auth`, `validate`, `webpush`, `backup`: palavras-passe e sessões, validação de formulários e datas, cifra das notificações (RFC 8291/8292) e cópias de segurança;
- `http`: arranca o servidor de produção (`build/`) e testa os fluxos de ponta a ponta (setup, login, CSRF, inventário, calendário, preparações, ideias, definições, export). É ignorado se ainda não houver build.

Os ícones PNG são gerados por `node scripts/generate-icons.js`, sem dependências.

### Estrutura

```
src/
├─ hooks.server.js          # sessão → locals.user; proteção de rotas e CSRF; arranque de cópias e notificações
├─ service-worker.js        # cache da app; navegação network-first com página offline
├─ lib/
│  ├─ dates.js              # semanas (domingo ou segunda), formatação pt-PT
│  ├─ constants.js          # categorias, locais, refeições do dia, cores, doses
│  ├─ stock.js              # indicadores de antiguidade/validade
│  ├─ inventory.js          # filtros da lista do inventário (voltar à lista)
│  ├─ labels/               # etiquetas: conteúdo (model.js), desenho (render.js), P15 por Bluetooth (p15.js), impressão e preferências (printing.svelte.js), código QR (qr.js)
│  ├─ components/           # BottomSheet, ItemPicker, PrepEditor, PersonPicker, DayChips, PushSettings, …
│  └─ server/
│     ├─ db.js              # node:sqlite + migrações (PRAGMA user_version)
│     ├─ migrations/        # 001_init.sql … 013_consistency.sql
│     ├─ auth.js            # scrypt, sessões, limite de tentativas
│     ├─ items.js           # inventário, mover doses entre locais
│     ├─ plan.js            # calendário; consumido/não consumido/desfazer em transação
│     ├─ preparations.js    # preparações, ingredientes, confirmar/desfazer por local
│     ├─ offline.js         # operações em lote, revisões e recibos de sincronização
│     ├─ ideas.js           # ideias
│     ├─ settings.js        # definições da casa
│     ├─ notifications.js   # notificações e agendamento (a cada minuto)
│     ├─ webpush.js         # Web Push sem dependências (RFC 8291 + VAPID)
│     ├─ android.js         # assetlinks.json da app Android
│     ├─ homeassistant.js   # etiquetas pelo Home Assistant (marklife.print)
│     └─ backup.js          # cópias diárias (VACUUM INTO)
└─ routes/
   ├─ +page.*               # Semana (?w=AAAA-MM-DD; painéis no URL)
   ├─ api/offline/          # cópia semanal e sincronização
   ├─ api/widget/           # refeições de hoje
   ├─ inventario/           # lista, novo, [id], [id]/etiqueta
   ├─ etiquetas/            # etiqueta livre; ha/ (imprimir e estado pelo Home Assistant)
   ├─ i/[id]                # endereço curto do código QR → /inventario/[id]
   ├─ ideias/               # bloco de notas (lista, nova, [id])
   ├─ definicoes/           # perfil, refeições da casa, notificações, palavra-passe, pessoas, dados
   ├─ login/ setup/ logout/
   ├─ .well-known/assetlinks.json  # Digital Asset Links da app Android (ANDROID_CERT_SHA256)
   └─ health/               # GET → "ok" (healthcheck do Docker)
static/offline*             # editor, cálculo de stock e armazenamento local
android/                    # app Android (Trusted Web Activity, servidor configurável)
```

Para adicionar uma migração, cria o ficheiro seguinte em `src/lib/server/migrations/` (ex.: `014_descricao.sql`). É aplicada no arranque seguinte, dentro de uma transação.

---

## Cuidados com o inventário e a sincronização

- **Edição simultânea** — Campos diferentes podem ser guardados em paralelo. Se duas pessoas mudarem o mesmo campo, conserva o teu texto e reabre a preparação para comparar. Se a sessão expirar, mantém o painel aberto, inicia sessão na mesma conta noutro separador e tenta guardar novamente.
- **Ingredientes** — As doses reservadas como ingredientes não podem mudar de local até ajustares a reserva. Se o stock for insuficiente, confirma explicitamente o desconto parcial. Duplicar uma preparação copia os dados gerais sem ingredientes nem refeições.
- **Datas** — Ao juntar doses a stock existente, prevalece o prazo mais próximo. Uma transferência para um novo item no congelador usa a data de congelação. Uma etiqueta de transferência identifica a caixa movida, enquanto a ficha agregada pode incluir caixas mais antigas.
- **Notificações** — Após um erro de envio, a Marmita repete a tentativa apenas nos dispositivos afetados, até três tentativas no mesmo dia, com pelo menos cinco minutos de intervalo.
- **Cópias de segurança** — Reserva os nomes `marmita-AAAA-MM-DD.db` em `data/backups/` para as cópias automáticas. Guarda as cópias manuais fora dessa pasta.

## Decisões de implementação

- **Painéis no URL**: o painel para adicionar (`?novo=AAAA-MM-DD.almoco`), o de uma entrada (`?entrada=ID`) e o de uma preparação (`?preparacao=ID`) são controlados por parâmetros do URL. Assim funcionam sem JavaScript e o botão "voltar" do telemóvel fecha-os.
- **Cookie `secure`**: só é ativado quando o navegador está mesmo a usar HTTPS (pelo cabeçalho `Origin` ou pelo `X-Forwarded-Proto`). Assim é possível usar a app em `http://IP-local:4004`, porque com `secure` o navegador descartaria o cookie.
- **Proteção CSRF**: a verificação do SvelteKit, que só aceita exatamente o `ORIGIN`, foi substituída por uma verificação própria em `hooks.server.js`, que aceita o host por onde a app está a ser acedida.
- **Pessoas**: ao agendar escolhe-se uma pessoa ou "Ambos" (com mais de 2 pessoas, "Todos"). Por omissão fica a pessoa com sessão iniciada. As refeições de todos mostram uma faixa com as cores de todas as pessoas. As cores são atribuídas ao criar cada conta e podem ser mudadas em Definições → Perfil.
- **Hora a partir da qual uma refeição fica "Por confirmar"**: pequeno-almoço às 11h, lanche da manhã às 12h, almoço às 15h, lanche da tarde às 18h e jantar às 22h.
- **Stock**: o stock nunca fica negativo. Cada refeição consumida guarda quanto foi realmente descontado, e é isso que "Desfazer" repõe, para não aparecerem doses que não existiam.
- **Preparações**: ao confirmar, as doses de cada local juntam-se ao item com o mesmo nome nesse local, ou criam um item novo. As refeições de "Para quando?" ficam com o frigorífico primeiro (as mais próximas) e o congelador depois. "Desfazer" retira as doses, repõe os ingredientes e apaga os itens que a preparação criou, se não forem usados noutro sítio.
- **Mover doses entre locais**: as refeições planeadas acompanham as doses (as mais próximas vão para o frigorífico, as mais distantes para o congelador). Se uma reserva não couber, a Marmita procura outra que caiba. Se o movimento criar um défice, ajusta a reserva ou a quantidade a mover.
- **Confirmações desligadas**: só contam como consumidas sozinhas as refeições a partir do dia em que a definição foi desligada.
- **Sessões**: duram 1 ano e são renovadas, no máximo uma vez por dia, quando a app é usada. Mudar a palavra-passe termina as outras sessões do utilizador.
- **Pesquisa e filtros do inventário**: são feitos no navegador e ignoram maiúsculas e acentos ("feijao" encontra "Feijão"). Os filtros ficam no URL.
- **Arquivar e apagar**: a lista tem "Arquivar". Um item arquivado pode ser reposto ou apagado definitivamente na página do item. As entradas do calendário mantêm o nome do item apagado.
- **Remover uma entrada consumida**: o stock não é reposto (a refeição foi mesmo consumida). Para o repor, desfazer o "Consumido" antes de remover.
- **Mover para outra semana**: depois de mover, a app mostra a semana de destino.
- **Indicador "+3 meses"**: só se aplica a itens no congelador.
- **Ordem no seletor de itens**: mais antigo primeiro; os itens sem doses livres aparecem no fim, esbatidos, e escolhê-los pede confirmação.

## Licença

[MIT](LICENSE)
