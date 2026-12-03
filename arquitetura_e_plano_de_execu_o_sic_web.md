# S.I.C. — Sistema Informativo de Comunicados (Arquitetura & Plano de Execução)

> **Documento Mestre de Engenharia** — Referência única de arquitetura, modelagem de dados, regras de negócio, fluxogramas e backlog ordenado para migração do SIC (Google Apps Script + Planilhas) para uma aplicação web escalável multi-unidade e multi-marca, integrada ao `api-gateway`, `dass_auth_service` e gerenciada via **PM2**.

## 1. Visão Geral e Stack Tecnológica

| Camada | Tecnologia | Responsabilidade |
| :--- | :--- | :--- |
| **Ingestão (Ponte)** | Google Apps Script (`Code.gs`) | Conector enxuto na conta funcional. Lê threads do Gmail e envia JSON + anexos via `POST` autenticado (`X-Webhook-Secret`) através do `api-gateway`. Não contém regras de negócio. |
| **Gateway & Auth** | `api-gateway` + `dass_auth_service` | Roteamento unificado (evita abertura de novas portas no servidor) e autenticação centralizada apenas para ações protegidas. Em desenvolvimento, usa `AUTH_MODE=mock`. |
| **Backend / API** | Node.js + Express.js + TypeScript | Motor de parsing de e-mails, motor tolerante de aprovação PCP, importação de catálogo ERP (`.xlsx`) e stream **SSE** (tempo real). |
| **ORM & Banco** | TypeORM + PostgreSQL 16 | Persistência relacional única no servidor Postgres da unidade (schema dedicado `sic` ou `pe_confirmado`), seguindo o padrão `PascalCase`/`camelCase`. |
| **Frontend** | Vue.js 3 (Vite) + TypeScript + Pinia + Tailwind CSS | Tela principal aberta por marca, Modo TV (chão de fábrica), Consulta QR Code ("Pé-Confirmado") e área de Gestão/Configurações protegida por login. |
| **Orquestração** | **PM2** (`ecosystem.config.cjs`) | Gerenciamento de processos Node.js em produção (auto-restart, logs centralizados e zero dependência de Docker). |

## 2. Matriz de Acesso (Aberto × Protegido)

A consulta operacional no chão de fábrica é **aberta** (sem barreira de login) e **separada por marca** (`NIKE`, `FILA`, `OSKLEN`, `UMBRO` e visão `MASTER/CORTE`). O login via `dass_auth_service` é exigido apenas onde há escrita, configuração ou identificação nominal.

| Área / Rota | Exige Login? | Comportamento |
| :--- | :---: | :--- |
| **Tela Principal / Consulta por Marca** (`/`, `/comunicados/:unit/:brand`) | **Não** | Aberta na rede interna. Lista comunicados `ACTIVE` separados por marca, com busca, DE/PARA, SKUs individuais e selos de *Enviado por* / *Liberado por*. |
| **Modo TV (Chão de Fábrica)** (`/tv/:unit/:brand`) | **Não** | Abre direto no pavilhão/marca sem senha; recebe alertas instantâneos via SSE. |
| **Página QR Code (Pé-Confirmado)** (`/qr/:unit/:brand/:slug`) | **Não** | Leitura instantânea no celular da linha, com filtro por SKU/combinação individual. |
| **Liberação PCP / Conferir Resposta** (`POST /api/dispatches/:id/approve`) | **Sim** | Exige autenticação para registrar `approverName` / `approverEmail` na auditoria. |
| **Edição de `DE/PARA` / Arquivamento** | **Sim** | Impede alterações acidentais nos comunicados oficiais. |
| **Confirmação Nominal / Gestão & Configurações** (`/hub/gestao`, `/gerador`, `/admin/catalogo`) | **Sim** | Restrito a perfis de gestão (`MASTER`, `ADMIN_BRAND`, `PCP`) via `dass_auth_service`. |

> **Estratégia de Desenvolvimento (`AUTH_MODE`):**
> * `AUTH_MODE=mock`: Middleware injeta um usuário de teste (`MASTER`) nas rotas protegidas para desenvolvimento e testes rápidos sem depender do gateway.
> * `AUTH_MODE=dass_auth`: Mesmo middleware valida o token/headers do `api-gateway` + `dass_auth_service` em produção, sem alterar controllers ou telas.

## 3. Diagrama de Arquitetura do Sistema

```mermaid
flowchart LR
    subgraph GW[Google Workspace]
        GMAIL[(Caixa Funcional Gmail)]
        GAS[Apps Script Bridge\nCode.gs]
        GMAIL -->|Leitura periódica 1-2min| GAS
    end

    subgraph INFRA[Ecossistema Interno Dass]
        GATEWAY[api-gateway\nRoteamento / Proxy]
        AUTH[dass_auth_service\nLogin & JWT - Só rotas protegidas]
    end

    subgraph PM2[Servidor Aplicação - PM2]
        WH[POST /api/webhooks/gmail\nX-Webhook-Secret]
        PARSER[Email Parser Service\nUnidades + SKUs + DE/PARA]
        ENGINE[Approval Engine\n3 Níveis Tolerantes]
        ERP[ERP Import Service\n.xlsx -> Catálogo]
        SSE[SSE Hub\nTempo Real por Unidade/Marca]
        API[Express REST API\nRotas Abertas + Protegidas]

        WH --> PARSER --> ENGINE
        ENGINE -->|Status = ACTIVE| SSE
    end

    subgraph STORAGE[Dados & Arquivos]
        PG[(PostgreSQL 16\nTypeORM)]
        FS[(Pasta Local de Uploads\nAnexos e Imagens)]
    end

    subgraph FRONTEND[Vue 3 + Tailwind CSS]
        PUB[Consulta por Marca\nAberta]
        TV[Modo TV Pavilhão\nAberta]
        QR[Tela QR Code\nAberta]
        ADMIN[Gestão / PCP / Config\nProtegida]
    end

    GAS -->|POST JSON + Anexos Base64| GATEWAY
    FRONTEND <-->|HTTP / SSE| GATEWAY
    GATEWAY <-->|Validação Token - Rotas Protegidas| AUTH
    GATEWAY <--> API
    GATEWAY -->|Rota Webhook| WH
    GATEWAY <-->|Stream SSE sem buffer| SSE
    ENGINE --> PG
    PARSER --> FS
    ERP --> PG
    API <--> PG
```

## 4. Fluxograma do Motor de Aprovação (Tolerante a Falhas Humanas)

O sistema **não exige escrita padronizada** nas respostas do PCP. Qualquer resposta ambígua cai em revisão assistida (`NEEDS_REVIEW`) em vez de morrer silenciosamente na caixa de entrada.

```mermaid
flowchart TD
    A[Chega Thread via Webhook] --> B[Identificar Unidades\nAssunto + Corpo vs FactoryUnit]
    B --> C[Extrair SKUs Separados\nCruzamento com ProductSku]
    C --> D{Possui ao menos 1\nbloco DE -> PARA?}

    D -- Não --> E[Status: MISSING_DE_PARA\nBloqueado para TV/QR\nVai para fila de correção na Gestão]
    D -- Sim --> F[Para cada Unidade da Thread:\nAnalisar respostas da conversa]

    F --> G{Houve resposta de\nPCP Local / Corp / Via Verde\npara esta unidade?}

    G -- Não --> H[Status: PENDING_PCP\nVisível na Gestão com botão\n'Liberar Manualmente']
    G -- Sim --> I{Sinal forte positivo?\nEx: 'ajustadas', 'ok', 'feito',\n'sem op', lista de OPs\nSEM '?' ou negativa}

    I -- Sim --> J[Status: ACTIVE\nGrava approverName + approvedAt\nDispara SSE na TV da Unidade]
    I -- Não / Ambíguo --> K[Status: NEEDS_REVIEW\nSalva lastReplySnippet\nCard na Gestão para\nliberação em 1 clique]

    E -->|Admin preenche DE/PARA| H
    K -->|Confirmação 1 clique| J
    H -->|PCP libera na Gestão| J

    J --> L{Todas as unidades\nda thread resolvidas?}
    L -- Sim --> M[Retorna allUnitsResolved: true\nApps Script aplica label SIC_CONCLUIDO]
    L -- Não --> N[Retorna allUnitsResolved: false\nApps Script continua monitorando]
```

## 5. Modelagem de Dados (Diagrama ER)

Padrão alinhado ao ecossistema Dass (`FactoryUnit` com `id`, `code`, `name`, `active`, `enableRequisitions`). O SIC não armazena senhas; mantém apenas `UserAccessScope` para vincular usuários do `dass_auth_service` aos perfis locais.

```mermaid
erDiagram
    FactoryUnit ||--o{ UserAccessScope : "escopo"
    FactoryUnit ||--o{ ApprovalRule : "possui"
    FactoryUnit ||--o{ CommunicationUnitDispatch : "recebe"
    FactoryUnit ||--o{ TvConfirmation : "registra"

    Brand ||--o{ UserAccessScope : "escopo"
    Brand ||--o{ ProductModel : "possui"
    Brand ||--o{ Communication : "classifica"

    ProductModel ||--o{ ProductSku : "contem"
    ProductModel ||--o{ Communication : "vincula"

    Communication ||--|{ CommunicationChange : "DE_PARA_obrigatorio"
    Communication ||--o{ CommunicationSku : "skus_separados"
    Communication ||--o{ CommunicationAttachment : "anexos"
    Communication ||--|{ CommunicationUnitDispatch : "despacho_por_unidade"

    ProductSku ||--o{ CommunicationSku : "referenciado_em"
    CommunicationUnitDispatch ||--o{ TvConfirmation : "confirmado_por"

    FactoryUnit {
        int id PK
        string code UK
        string name
        boolean active
        boolean enableRequisitions
        string[] aliases
    }

    UserAccessScope {
        int id PK
        string authUserId UK
        string email
        string displayName
        enum role
        int factoryUnitId FK
        int brandId FK
        boolean active
    }

    Brand {
        int id PK
        string code UK
        string name
        boolean active
    }

    ProductModel {
        int id PK
        int brandId FK
        string erpDescription
        string shortName
        string qrSlug UK
        boolean active
    }

    ProductSku {
        int id PK
        int modelId FK
        string skuCode UK
        string combination
        string unitMeasure
        boolean active
    }

    Communication {
        int id PK
        string gmailThreadId UK
        int brandId FK
        int modelId FK
        string rawModelName
        string projectCode
        string operation
        string subject
        text rawBody
        enum combinationScope
        string senderName
        string senderEmail
        jsonb evaluationMatrix
        timestamp createdAt
    }

    CommunicationChange {
        int id PK
        int communicationId FK
        string processName
        text fromText
        text toText
        string[] targetSkuCodes
        int sortOrder
    }

    CommunicationSku {
        int id PK
        int communicationId FK
        int productSkuId FK
        string skuCode
        string combinationLabel
    }

    CommunicationUnitDispatch {
        int id PK
        int communicationId FK
        int factoryUnitId FK
        enum status
        string effectiveSchedule
        string approverName
        string approverEmail
        string approvalType
        text lastReplySnippet
        string[] adjustedOrders
        timestamp approvedAt
    }

    TvConfirmation {
        int id PK
        int dispatchId FK
        int factoryUnitId FK
        string tvIdentifier
        string confirmedByUser
        timestamp confirmedAt
    }
```

## 6. Regras de Negócio Obrigatórias

1. **Multi-Unidade Independente:** Um único e-mail com `(Unidade: SEST/ITB)` gera **1 `Communication`** e **2 `CommunicationUnitDispatch`**. A liberação de `SEST` não libera `ITB` e vice-versa.
2. **Separação Estrita de SKUs:** Nunca concatenar SKUs em texto único. Cada linha `SKU 1455228 - TENIS FILA VELOCE MASCULINO BLACK/WHITE` gera um registro individual em `CommunicationSku` e enriquece `ProductSku.combination`.
3. **Bloco DE / PARA Obrigatório:** Todo comunicado exige ao menos 1 registro em `CommunicationChange` (`fromText` e `toText`). Sem isso, o despacho fica retido em `MISSING_DE_PARA`.
4. **Dupla Autoria Visível:** Tela principal, Modal, TV e QR Code devem exibir sempre:
   * **Enviado por:** `senderName` (Engenharia / Ficha Técnica).
   * **Liberado por (PCP):** `approverName` + data/hora de aprovação.
5. **Separação por Marca na Tela Principal:** A entrada principal do sistema exibe os comunicados separados por marca (`NIKE`, `FILA`, `OSKLEN`, `UMBRO` e `CORTE/MASTER`) sem exigir login.
6. **Catálogo ERP (`.xlsx`):** O importador pula as 3 primeiras linhas de cabeçalho do relatório e deduplica `(Marca, Descrição, Produto)` em memória antes do upsert em lote no PostgreSQL.

## 7. Estrutura de Pastas do Repositório

```text
sic-web/
├── SIC_ARQUITETURA_E_PLANO.md      # Este documento
├── ecosystem.config.cjs            # Configuração PM2 (sic-backend + serve do frontend)
├── apps-script-bridge/
│   └── Code.gs                     # Ponte Gmail -> POST via api-gateway
├── backend/                        # Node.js + Express + TypeScript + TypeORM
│   ├── src/
│   │   ├── config/
│   │   │   ├── data-source.ts      # Conexão TypeORM (PostgreSQL da unidade)
│   │   │   └── env.ts              # Validação de variáveis de ambiente (Zod)
│   │   ├── entities/               # 12 entidades TypeORM (inclui UserAccessScope)
│   │   ├── migrations/             # Migrations versionadas
│   │   ├── seeds/
│   │   │   └── initial.seed.ts     # FactoryUnits, Brands, ApprovalRules iniciais
│   │   ├── services/
│   │   │   ├── emailParser.service.ts
│   │   │   ├── approvalEngine.service.ts
│   │   │   ├── erpImport.service.ts
│   │   │   ├── storage.service.ts
│   │   │   └── sseHub.service.ts
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── middlewares/            # auth.middleware.ts (mock | dass_auth), webhookSecret.ts, errorHandler.ts
│   │   └── server.ts
│   ├── uploads/                    # Anexos e imagens dos comunicados
│   ├── tests/                      # Testes unitários do parser e motor PCP
│   └── package.json
└── frontend/                       # Vue 3 + Vite + TypeScript + Pinia + Tailwind
    ├── src/
    │   ├── api/                    # Cliente HTTP + EventSource SSE
    │   ├── router/index.ts         # Rotas abertas (Consulta/TV/QR) + Guards nas rotas de Gestão
    │   ├── stores/                 # auth.store.ts, communications.store.ts
    │   ├── components/
    │   │   ├── AuthorshipBar.vue   # Selos "Enviado por" + "Liberado por"
    │   │   ├── DeParaCard.vue      # Destaque visual DE (vermelho) -> PARA (verde)
    │   │   ├── SkuBadgeList.vue    # Badges individuais por SKU/Combinação
    │   │   ├── CommunicationModal.vue
    │   │   └── TvUrgentModal.vue   # Tela vermelha bloqueante + confirmação
    │   └── views/
    │       ├── HomePortalView.vue  # Tela principal aberta (seleção e consulta por marca)
    │       ├── TvView.vue          # Modo TV chão de fábrica (aberta)
    │       ├── QrPublicView.vue    # Tela QR Code Pé-Confirmado (aberta)
    │       ├── ManagementHubView.vue # Área protegida (Aprovar PCP, Revisões, Sem DE/PARA, Config)
    │       ├── GeneratorView.vue   # Gerador de placas 54x86mm (protegida)
    │       └── CatalogAdminView.vue # Importação .xlsx ERP (protegida)
    └── package.json
```

## 8. Plano de Execução por Fases e Tarefas (Checklist)

### Fase 1 — Fundação, PM2 e Banco de Dados
- [x] **1.1** Criar `ecosystem.config.cjs` (PM2) e arquivos `.env.example` (`AUTH_MODE=mock` por padrão em dev).
- [x] **1.2** Inicializar projeto `backend/` (Express + TypeScript + TypeORM + Zod) apontando para o PostgreSQL da unidade.
- [x] **1.3** Criar as 12 entidades TypeORM em `backend/src/entities/` (com `FactoryUnit` no padrão da empresa e `UserAccessScope`).
- [x] **1.4** Criar `auth.middleware.ts` suportando `AUTH_MODE=mock` (agora) e `AUTH_MODE=dass_auth` (produção).
- [x] **1.5** Gerar e rodar a migration inicial + executar `initial.seed.ts` (`FactoryUnit`, `Brand`, `ApprovalRule`).

### Fase 2 — Catálogo ERP e Inteligência de E-mail (Coração do Backend)
- [x] **2.1** Implementar `erpImport.service.ts` + endpoint `POST /api/catalog/import` (pular 3 linhas, deduplicar em memória, upsert em lote).
- [x] **2.2** Implementar `emailParser.service.ts` (unidades, marca, SKUs separados com combinação e blocos obrigatórios `De -> Para`).
- [x] **2.3** Implementar `approvalEngine.service.ts` (motor tolerante de 3 níveis: `ACTIVE`, `NEEDS_REVIEW`, `PENDING_PCP` por unidade).
- [x] **2.4** Escrever testes unitários usando o e-mail real `Veloce (Unidade: SEST/ITB)` validando SEST (sem OP) e ITB (com lista de OPs).
- [x] **2.5** Implementar `POST /api/webhooks/gmail` protegido por `X-Webhook-Secret`, salvando anexos em `backend/uploads/` e retornando `{ allUnitsResolved }`.

### Fase 3 — Endpoints Operacionais e Tempo Real (SSE)
- [x] **3.1** Implementar endpoints **abertos** de leitura por marca (`GET /api/public/communications`), detalhe e QR Code (`GET /api/qr/:unitCode/:brandCode/:slug`).
- [x] **3.2** Implementar endpoints **protegidos** de gestão: edição de `De/Para`, liberação manual/revisão (`POST /api/dispatches/:id/approve`) e arquivamento.
- [x] **3.3** Implementar `sseHub.service.ts` + `GET /api/events/:unitCode/:brandCode` (com `X-Accel-Buffering: no` e `Cache-Control: no-cache`).
- [x] **3.4** Implementar `POST /api/tv/confirm` (gravação de auditoria em `TvConfirmation`).

### Fase 4 — Frontend Vue 3 + Tailwind CSS
- [x] **4.1** Inicializar `frontend/` (Vue 3 + Vite + Pinia + Vue Router + Tailwind com dark mode).
- [x] **4.2** Criar componentes compartilhados: `AuthorshipBar.vue`, `DeParaCard.vue`, `SkuBadgeList.vue` e `CommunicationModal.vue`.
- [x] **4.3** Construir `HomePortalView.vue` (aberta, separada por marca, com botão discreto "Área de Gestão").
- [x] **4.4** Construir `TvView.vue` (aberta, SSE em tempo real + `TvUrgentModal.vue`) e `QrPublicView.vue` (aberta, filtro por SKU individual).
- [x] **4.5** Construir área protegida: `ManagementHubView.vue` (abas Pendentes PCP, Conferir Resposta, Sem DE/PARA, Config), `GeneratorView.vue` (54×86mm A4) e `CatalogAdminView.vue` (upload `.xlsx`).

### Fase 5 — Ponte Apps Script e Integração `dass_auth_service` / `api-gateway`
- [ ] **5.1** Escrever `apps-script-bridge/Code.gs` enxuto (rodando em paralelo com label própria `SIC_V2_ENVIADO` nos testes, sem afetar o SIC antigo).
- [ ] **5.2** Ativar `AUTH_MODE=dass_auth` e registrar as rotas do SIC no `api-gateway` (abertas, protegidas, SSE e webhook).

### Fase 6 — Deploy em PM2 e Go-Live
- [ ] **6.1** Subir processos via `pm2 start ecosystem.config.cjs` + `pm2 save`.
- [ ] **6.2** Rodar importação inicial da planilha `DADOS-2025-2026-FILIAL-SEST.xlsx`.
- [ ] **6.3** Piloto em 1 pavilhão (ex: FILA SEST) em paralelo com o sistema antigo por 1 semana antes de desligar as planilhas.