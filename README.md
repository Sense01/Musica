# Drums

Leitor de música para iPhone (e computador) que toca as músicas de uma pasta do **Google Drive**. É uma app web: não precisa da App Store, abre no browser e pode ser instalada no ecrã principal.

**Abrir:** https://sense01.github.io/Musica/

Versão atual: **65**

---

## Instalar no iPhone

1. Abre o endereço acima no **Safari**.
2. Toca em **Partilhar** → **Adicionar ao ecrã principal**.
3. Abre a app a partir do ícone **Drums**.

As atualizações chegam sozinhas: basta fechar e voltar a abrir a app com internet. A versão instalada aparece no fundo da página **Definições**.

## Configurar o Google Drive

1. No [Google Cloud Console](https://console.cloud.google.com/), cria uma **chave de API** com a **Drive API** ativa.
   Restringe a chave ao site `sense01.github.io/*` e só à Drive API.
2. Põe as músicas numa pasta do Drive e partilha-a como **«Qualquer pessoa com a ligação»**.
3. Na app, abre **Definições**, cola a chave e a ligação da pasta e toca em **Guardar e sincronizar**.

### Nomes dos ficheiros

- Formato recomendado: `Artista - Título.mp3` (também `m4a`, `aac`, `wav`, `flac`, `ogg`, `opus`).
- Números no início são ignorados: `173 - Artista - Título.mp3` e `01. Título.mp3` funcionam.
- Se o ficheiro tiver etiquetas (ID3), o título, o artista, o álbum, o número da faixa e a capa podem vir das etiquetas. A leitura vem **desligada** (Definições → «Ler álbuns e capas de dentro dos ficheiros»): cada leitura é um download ao Drive e, com muitos, o Google bloqueia a chave («automated queries») e nenhuma música toca. Sem ela, o título e o artista vêm do nome do ficheiro e as capas do Deezer/iTunes.
- Letras: um ficheiro `.lrc` com o mesmo nome do áudio, na mesma pasta.

---

## Funcionalidades

### Arranque
- **Animação completa** (~2,2 s) só na primeira abertura e depois de cada atualização: a bateria monta-se a tempo, a 120 BPM (bombo no tempo 1, caixa e timbalões nas colcheias seguintes, pratos no tempo 3, baquetas em colcheias), e «Drums» entra letra a letra num rufo, seguido de «toca alto». Ao fim de 1 s aparece «Toca para saltar».
- **Nas outras aberturas** (~0,8 s): o ícone dá uma batida e entra na app.
- O ecrã de arranque sai quando a biblioteca está desenhada (no máximo 5 s). No fim, o ícone voa para o seu lugar na app (o ícone do menu lateral no computador, a capa do mini-leitor no iPhone) numa curva suave: os cantos ganham a forma do destino, o brilho apaga-se e, no último terço, o ícone funde-se com a capa, que o recebe com um pequeno ressalto; se não estiver visível, o ecrã só se dissolve. Com «reduzir movimento», só dissolve.
- No iPhone não há clarão: a imagem de arranque do sistema, o fundo do ecrã de arranque e a cor da app instalada são o mesmo escuro (`#0a0a0b`). A barra de estado é translúcida, com uma faixa por trás do relógio.

### Biblioteca
- **Ouvir agora:** ouvidas recentemente e adicionadas recentemente; cada secção toca a sua própria lista.
- **Músicas:** ordenar por nome, artista ou mais recentes; botão **Atualizar**.
- **Sincronização automática** com o Drive a cada minuto e sempre que a app volta a abrir.
- **Álbuns**, a partir das etiquetas dos ficheiros.
- **Playlists:** criar, renomear, apagar, adicionar e remover músicas.
- **Favoritas** (♥).
- **Fila:** «Tocar a seguir» e «Adicionar à fila»; tocar numa música da fila salta para ela sem apagar o resto.

### Artistas
- **Página de cada artista** com todas as músicas onde o nome aparece: a solo, em colaboração («A, B», «A x B») e em participações no título («feat.», «part.», «com»).
- Duplas como «Felipe & Rodrigo» ficam juntas; «A & B» só é separado se um deles também tiver músicas a solo.
- **Fotos dos artistas** (Deezer); sem foto, usa a capa de uma música do artista. Enquanto a foto não chega mostra só um fundo de cor com uma nota, para a imagem não trocar duas vezes; depois entra com um fade.
- **Tocar tudo** e **Aleatório**; contagem de músicas e de colaborações.
- O **nome do artista é clicável** no leitor; o menu ⋯ de cada música tem «Ver …» para cada artista.

### Pesquisa
- Ignora acentos e a ordem das palavras («joao pos» encontra «Pós – João Gustavo e Murilo»).
- Secção **Artistas** com os cantores encontrados.
- **Filtro por cantor** nos resultados.
- A pesquisa fica guardada ao voltar de uma página de artista.

### Leitor
- Mini-leitor, leitor em ecrã inteiro (fecha com a seta ou arrastando para baixo) e barra de cima no computador.
- Aleatório, repetir (uma música / tudo), temporizador de sono (15–60 min ou no fim da música), velocidade (0,75×–2×), AirPlay.
- **Cópia de segurança (Definições):** «Guardar cópia» cria um ficheiro com as definições, favoritos, playlists, histórico e tempos de letra acertados (no iPhone abre a folha de partilha, para guardar em Ficheiros); «Repor cópia» lê esse ficheiro e reabre a app. As caches (capas, fotos, letras, lista do Drive, músicas guardadas e análise das músicas) ficam de fora e voltam a ser buscadas ou descarregadas; o histórico de audição entra.
- **Ecrã bloqueado, Centro de Controlo, CarPlay e botões do volante:** título, artista, capa e os botões ⏮ ⏯ ⏭ (música anterior, tocar/pausa, seguinte) e a barra para avançar (através do Media Session do iPhone). A app tem um identificador próprio no manifesto (`id`), para que tocar na música no ecrã bloqueado abra a Drums e não outra app web do ecrã principal (só vale para instalações feitas a partir da versão 60: guarda uma cópia, remove a app do ecrã principal, volta a adicioná-la pelo Safari e repõe a cópia).
- **Letras** sincronizadas: ficheiro `.lrc` no Drive, depois lrclib.net, depois as etiquetas do ficheiro. Tocar numa linha salta para esse momento.
  - Rejeita versões com outros tempos: «sped up», «slowed», «nightcore», «remix», «ao vivo», «acústico», «karaoke»… (salvo se o próprio ficheiro também o for). Sem saber ainda a duração da música, não usa tempos; quando a duração chega, volta a procurar.
  - Do lrclib só aceita a letra com o mesmo título (sem «(Official Audio)», «(Ao Vivo)», hashtags…) e o mesmo artista. Os tempos só se usam se a duração coincidir (±3 s); se for de outra versão, a letra aparece sem tempos. Sem artista no nome do ficheiro, só aceita com a mesma duração.
  - Se a música ainda está a descarregar, espera pela duração (até 20 s) antes de procurar.
  - **⏱ Acertar tempos** (botão em baixo, na letra): com a música a tocar, tocar numa linha dá-lhe o segundo atual. A primeira linha acertada desloca a letra toda (corrige uma introdução a mais); uma segunda, mais à frente, acerta também a velocidade: os tempos entre as duas e depois delas esticam ou encolhem na mesma proporção (letra de uma versão mais rápida ou mais lenta). Tocar no tempo à esquerda deixa escrever um tempo exato (ex.: `1:23,4`). Também dá para criar tempos numa letra que não os tinha. Os tempos ficam guardados por música; «Repor original» volta aos do lrclib.
  - **Ao ritmo da voz:** a frase atual enche-se da esquerda para a direita, através das várias linhas do ecrã, até à frase seguinte (no máximo ~80 ms por letra, para as pausas não atrasarem). A letra desliza com calma (0,7 s), com a frase atual a um terço do topo, e não desliza durante 4 s se o utilizador mexer na letra.
  - **Relógio próprio da letra:** lê a posição do leitor quando a música arranca, pára, muda de velocidade ou salta (botões, barra, ecrã bloqueado), e no resto do tempo conta pelo relógio do aparelho, a cada fotograma. Diferenças pequenas (até 1 s) corrigem-se aos poucos; um salto maior sem aviso do leitor é ignorado se passar em menos de 6 s. Assim a letra não salta várias linhas de uma vez quando o iPhone se engana na posição, e os tempos acertados à mão usam o mesmo relógio. Os saltos ficam no «Registo de falhas de reprodução».
  - No fim da letra, «Letra errada? Procurar outra» passa à seguinte que condiz; as letras marcadas como erradas ficam guardadas e não voltam a aparecer.
- **Transferir** a música para o aparelho.
- Atalhos de teclado no computador: Espaço (tocar/pausa), ← → (10 s), Enter, Esc.
- Se uma música falhar, a app tenta outra vez (retomando no mesmo segundo), passa à seguinte e regista a causa em **Definições → Registo de falhas de reprodução**.
- Se a música parar a meio sem erro (15 s à espera sem o tempo andar), recarrega e continua no mesmo ponto.
- Ao dar ▶, a música é descarregada inteira num só pedido para a memória, salvo se estiver guardada no aparelho (o progresso aparece à volta do botão de play, num indicador ondulado ao estilo Material 3 Expressive: a onda avança com o download, fecha sempre o círculo antes de desaparecer (mesmo num download rápido) e o ícone encolhe; sem tamanho conhecido, roda um arco ondulado) e toca daí: avançar e recuar não fazem pedidos ao Drive. Ao passar à seguinte, a anterior é apagada da memória. Só ficam guardadas no aparelho as que descarregares (ver «Ouvir sem internet»).
- Nos últimos 30 s de uma música, a seguinte é descarregada para a memória, para não parar entre músicas com o ecrã bloqueado.
- Pausa durante o download: o download continua e a música fica pronta, sem tocar.
- Ao abrir a app, a última música aparece mas só é descarregada quando carregares em ▶.
- **Resumo de novidades:** depois de uma atualização, aparece uma vez um cartão com as novidades da versão atual (mesmo que tenhas saltado várias versões, só mostra as da última). Enquanto está aberto, o contorno do ecrã brilha suavemente, meio transparente (vermelhos da app e branco a rodar devagar, seguindo os cantos arredondados do iPhone), e o cartão tem uma poça de luz vermelha por baixo de «Desliza para fechar», que acende enquanto o puxas. Fecha-se deslizando-o para a esquerda (ou com Esc no computador). Sem animação se o aparelho pedir movimento reduzido. Numa instalação nova não aparece.

### Ouvir sem internet
- **Descarregar** uma playlist (botão na playlist ou numa playlist sugerida), a **biblioteca toda** («Descarregar tudo» em Músicas ou em Definições) ou uma música (menu ⋯ → «Guardar no aparelho»). As músicas guardadas têm a marca ⬇ vermelha e tocam sem rede, sem pedidos ao Drive.
- **Fila de downloads:** no máximo 2 ao mesmo tempo (1 enquanto a música que vais ouvir descarrega), uma pequena pausa entre cada uma, e cada falha volta ao fim da fila com espera crescente (4 s, 8 s, 16 s; desiste à 4.ª e regista em «Registo de falhas de reprodução»). Se o Google responder 403/429, a fila toda espera (1, 2, 4… até 15 min). A fila fica guardada: se a app fechar a meio, continua ao voltar a abrir, e sem rede espera que ela volte.
- **Barra de progresso** por cima do mini-leitor (canto inferior direito no computador): a mesma onda do indicador à volta do play, passada do círculo para uma linha — onda vermelha na parte feita, folga e pista lisa, a mesma fase e suavização, a onda acalma no início e no fim e a barra fecha-se depressa no fim, como o anel. Sem progresso conhecido, corre um segmento ondulado. Botões de pausa e cancelar. Com «reduzir movimento» ou em pausa, a onda fica parada.
- **Onde ficam:** dentro da app (IndexedDB), com pedido de armazenamento persistente. Uma app web no iPhone não pode escrever numa pasta da app Ficheiros sem perguntar a cada ficheiro; para isso existe **«Exportar .zip»** (numa playlist): junta as músicas guardadas num só `.zip` (`Playlist/01 - Artista - Título.mp3`…) e abre uma única vez a folha de partilha → «Guardar em Ficheiros». Até 4 GB por `.zip`.
- **Definições → Ouvir sem internet:** quantas músicas e quanto espaço ocupam, espaço livre para a app, «Apagar músicas guardadas». Se o sistema apagar o armazenamento, a app nota-o ao abrir e tira as marcas.

### Aleatório inteligente
- O aleatório já não é ao calhas: a música seguinte é sorteada entre 48 candidatas, com mais peso para as de **semelhança ligeira a moderada** com a atual (70%) e a anterior (30%). Iguais demais ou diferentes demais pesam pouco.
- **Semelhança** (0 a 1) com o que se souber de cada música: género (30%), artista (25%: o mesmo, colaborações, artistas parecidos no Deezer, artistas que ouves juntos), andamento (15%, BPM; meio/dobro do tempo conta como parecido), energia (15%) e temas da letra (15%).
- **Sem repetições:** nunca o mesmo artista seguido (se houver outra opção), menos peso para artistas das últimas 3 e para as ouvidas há pouco. **Exploração:** 8% das escolhas são livres, para a fila evoluir sem ficar presa num estilo.
- Pode desligar-se em Definições (volta ao aleatório puro).

### Playlists sugeridas para ti
- No início, 3 a 5 playlists feitas pela app, cruzando **tema da letra** (melancolia, romance, desamor, festa, motivação, reflexão), **tipo de música** (género, BPM, energia) e **afinidade de artistas** (os mais ouvidos, parecidos, ouvidos na mesma sessão), pesadas pelo que mais ouves e pelas favoritas. Ex.: «Mix Foco & Letras Profundas», «Na Vibe de …», «Sofrência & Desamores», «Ritmo Alto», «Descobertas em …», «Redescobre».
- Mudam sozinhas quando juntas músicas, ouves (conta a partir de 30 s) ou marcas favoritas. Cada uma: Tocar, Aleatório, Guardar como playlist, Descarregar, Exportar .zip.
- **Análise das músicas** (em segundo plano, uma de cada vez, só com a app aberta): género do álbum, BPM e volume no Deezer, artistas parecidos no Deezer e a letra no lrclib.net, classificada por palavras-chave (português, inglês e espanhol). Fica guardada no aparelho; o progresso aparece em Definições.

### Capas
- Primeiro as capas guardadas dentro dos ficheiros; se não houver, procura no **Deezer**, depois no **iTunes**, depois no **MusicBrainz**.
- Só aceita capas em que o artista e o título coincidem (tolera pequenas diferenças no título).
- **Escolher capa…** no menu ⋯ de cada música, com várias opções; também dá para remover.
- **Voltar a procurar capas em falta** e contador de capas em **Definições**.

### Modo carro
- Ecrã simplificado: fundo com a capa desfocada, relógio, capa e título grandes, barra de progresso e **três botões enormes**.
- **Gestos:** deslizar para o lado muda de música; tocar fora dos botões pausa/retoma.
- **Atalhos:** Continuar, Favoritas (aleatório), Aleatório (biblioteca toda).
- **Botão de navegação** que abre o Waze.
- **Ecrã sempre ligado** enquanto o modo carro está aberto.
- **Ligar à mão:** botão 🚗 no leitor ou «Modo carro» no menu ⋯.
- **Automático (opcional):** em **Definições**, ativa «Modo carro automático». Liga acima de ~20 km/h (GPS) e desliga após 3 minutos parado. Quem sai à mão durante a viagem (ex.: passageiro) não volta a ver o modo até à viagem seguinte.

### Importar e transferir listas
- **Importar lista:** cola uma playlist da app Música (Mac) ou um ficheiro `.txt`/`.rtf`, ou uma música por linha («Artista - Título»). As músicas que existem no Drive passam a favoritas.
- **Gerar ficheiro com links do YouTube** (e só das não encontradas), em CSV.
- **Excel de uma playlist** (em **Definições**): cria o ficheiro `.xlsx` (Título | Artista | Link YouTube (pesquisa) | BPM | Compasso | Notas de ritmo) que o Prompt de Download usa. O link é clicável: o do próprio vídeo, se a lista já o tiver, ou uma pesquisa por «Artista Título» no YouTube. BPM, Compasso e Notas de ritmo ficam vazios, para preencheres. Limpa os caracteres estragados, guarda tudo como texto (um título que pareça uma data não vira data) e, no fim, o botão **Copiar prompt para este ficheiro** copia o prompt já com o nome do ficheiro preenchido.
  - **Enviar para o Google Drive (opcional):** em **Definições → Excel no Google Drive**, cada pessoa entra com a sua conta Google e escolhe a pasta («Escolher pasta») ou cria uma («Criar pasta nova»). A partir daí, «Gerar Excel» cria o ficheiro diretamente nessa pasta, sem o descarregar. Um ficheiro criado pela app nunca é substituído (o seguinte fica «Nome (2).xlsx»). Se o envio falhar, o Excel é descarregado para o aparelho. A sessão do Google dura 1 hora; depois disso, a app passa pelo Google ao gerar o Excel, volta sozinha e continua o envio.
  - **Shazam (iPhone):** o atalho «Shazam para a Drums» reconhece a música que está a tocar e junta uma linha `Artista - Título` a `iCloud Drive/Shortcuts/Shazam.txt` (na app Ficheiros em português, a pasta chama-se «Atalhos»); «Copiar Shazam» copia esse ficheiro. O botão **Colar do Shazam** lê a área de transferência, tira as repetidas (sem ligar a acentos nem maiúsculas; versões como «(Remix)» contam como outra música) e gera `Shazam DD-MM.xlsx`. Se a leitura for recusada ou vier vazia, dá para colar a lista na caixa e tocar em «Gerar Excel». Os dois atalhos instalam-se pelos links dessa página; os passos estão em «Como ligar cada aplicação».
  - **Spotify:** inicia sessão e lê as **músicas de que gostaste** ou uma playlist tua/colaborativa. Precisa de uma app gratuita em developer.spotify.com (Redirect URI `https://sense01.github.io/Musica/`, Client ID colado na app). A conta que cria essa app tem de ter Premium (regra do Spotify desde 2026).
  - **Apple Music:** a Apple não deixa ler playlists por ligação, por isso copia as músicas na app Música (Cmd+A, Cmd+C) e cola-as. No iPhone, podes usar um Atalho que copia a playlist.
  - **YouTube / YouTube Music:** ligação de uma playlist pública ou não listada. Usa a tua chave de API com a «YouTube Data API v3» ativa e põe no Excel os links diretos dos vídeos.
  - **Deezer:** ligação de uma playlist pública ou do teu perfil (favoritas). Não precisa de configuração.
- **Prompt de Download** (em **Definições**): copia um prompt pronto para pedir ao Claude que descarregue as músicas de uma lista com o yt-dlp.

### Sem internet

- **Rede instável (carro, túneis):** se a ligação ao Drive falhar, a app fica na mesma música, diz «continuo quando a rede voltar» e retoma sozinha (até 15 minutos), em vez de saltar músicas.
- A app abre sem rede; tocam as músicas guardadas no aparelho (as outras precisam do Drive).
- Com rede, vai sempre buscar a versão mais recente.

---

## Privacidade

Não há servidor próprio: tudo fica guardado no aparelho (definições, favoritas, playlists, fila, capas, fotos, músicas descarregadas, análise das músicas e histórico de audição).

| Serviço | O que recebe | Quando |
|---|---|---|
| Google Drive | a chave de API e os pedidos dos ficheiros | sempre |
| Google Drive (conta de cada pessoa) | o Excel; a app só acede à pasta escolhida e aos ficheiros que cria | ao gerar um Excel, se houver uma pasta escolhida em Definições |
| lrclib.net | artista e título | letras online ligadas; análise das músicas ligada |
| Deezer (análise) | artista e título, ids do Deezer | «Aleatório inteligente e playlists sugeridas» ligado |
| Deezer, iTunes, MusicBrainz | artista e título (ou nome do artista) | capas online ligadas |
| Waze | nada (só abre a app) | ao tocar no botão |

A **localização** só é usada se ligares o modo carro automático, só com a app aberta, e nunca sai do aparelho.

## Limitações conhecidas

- A app não aparece como app própria no ecrã do CarPlay (isso exige uma app nativa aprovada pela Apple); no CarPlay aparece no «A tocar».
- Não é possível aparecer no leitor de música do Waze (exige ser parceiro do Waze e uma app nativa).
- O iPhone não deixa as apps web saberem se o CarPlay ou o Vehicle Motion Cues estão ligados; por isso o modo carro automático usa a velocidade do GPS.
- No iPhone, o volume é controlado só pelos botões do telefone.

---

## Desenvolvimento

### Entrada com o Google (uma vez, só para quem publica a app)

O envio do Excel para o Drive precisa de um Client ID, na constante `GD_ID` do `index.html`. É público e serve para todos os utilizadores. No [Google Cloud Console](https://console.cloud.google.com/):

1. Ativa a **Google Drive API** e a **Google Picker API**.
2. Em **Google Auth Platform**, configura a app como **Externa**, junta o âmbito `drive.file` (não sensível) e publica-a (**Em produção**), para que qualquer pessoa possa entrar.
3. Em **Clientes**, cria um cliente do tipo **Aplicação Web**, com a origem JavaScript `https://sense01.github.io` e o URI de redirecionamento `https://sense01.github.io/Musica/`.

| Ficheiro | Para quê |
|---|---|
| `index.html` | a app inteira (HTML, CSS e JavaScript) |
| `sw.js` | service worker: abrir sem internet e atualizar logo |
| `manifest.webmanifest` | nome, cores e ícones da app instalada |
| `startup/` | imagens de arranque do iPhone, geradas por `scripts/startup-images.js` (`npm run startup-images`, usa o WebKit do Playwright: `npx playwright-core install webkit`); tamanhos em `scripts/startup-sizes.json` |
| `atalhos/` | atalhos do iPhone para o Shazam, já assinados (`shortcuts sign -m anyone`) |
| `test/` | testes num browser simulado (jsdom) |

```bash
npm install
npm test
```

Ao publicar uma versão nova, sobe o número em `Versão N` e `APPV` (no `index.html`), em `drums-vN` (no `sw.js`) e em «Versão atual» (neste README), e reescreve `NEWS` com as novidades dessa versão — os testes confirmam que os números coincidem.

Se mudares o ícone do ecrã de arranque, volta a gerar as imagens e muda o nome da cache `drums-startup-N` no `sw.js`.

A app é publicada pelo GitHub Pages a partir do ramo `main`.
