# Progresso do Projeto — Currículo Priorizado 2027

**Data de registro:** 21/12/2026  
**Build atual:** `#93` (`src/buildInfo.json`)  
**Workspace:** `c:\Users\lluiz\Desktop\Curriculo Priorizado 2027\currículo-priorizado`

---

## 1. Resumo das entregas concluídas

### Etapa 1 — Build #90 (concluída)
- Revisão geral do código.
- Aprimoramento do motor de edição no menu **Meu Template** (`.docx` / `.xlsx`).
- Reformulação visual seguindo a identidade **Ateliê Editorial Pedagógico** (papel quente `--bg-card`/`--bg-elevated`, terracota `#B83A22`, tinta prussiana `#1B3B66`, âmbar quente `#FCF6EC`/`#DFC496`).

### Etapa 2 — Build #91 (concluída)
- **Ingestão dos PDFs oficiais SEDUC-SP 2027:** 14 novos módulos gerados e integrados aos 2 de Matemática pré-existentes, totalizando **16 módulos `*2027Data.ts`** em `src/data/`.
  - Correção de escapes `\b` e `\f` na extração PDF (ex.: `Handebol: contextualização` em `educacaoFisicaEF2027Data.ts` e `Explicações para a forma da Terra` / `hindus` em `cienciasEF2027Data.ts`).
  - Correção da junção de números de aula divididos em dois dígitos em Ciências EF.
  - Pasta temporária `.tmp_pdfs_2027/` removida após validação.
- **Isolamento estrito da base de 2027 (zero fallback silencioso para 2026):**
  - `curriculumData2027` construído exclusivamente a partir dos 16 módulos oficiais de 2027 (`otherSubjectsCurriculumData` removido de 2027).
  - `curriculumData2026` mantido 100% intacto.
  - `combinedData2027`, `getOfficialCurriculumData(..., '2027')` e `planGenerator.ts` não incluem mais dados legados de 2026 (`Diversificada`, `Itinerários`, `Técnico`).
  - Adicionados os helpers `hasOfficial2027SubjectData` e `getAvailableGradesForOfficialSubject`.
- **Avisos “Sistema sendo atualizado em breve”:**
  - Exibidos em toda a interface quando `academicYear === '2027'` e `dataSource === 'oficial'` para disciplinas/categorias sem arquivo de 2027, com atalhos para **Usar base de 2026** e **Importar Planilha Própria**.
  - Seletores marcam disciplinas ausentes em 2027 com o sufixo `(Em breve)`.
  - Disciplinas com séries parciais no Ensino Médio exibem aviso indicando exatamente quais séries existem na base de 2027.
- **Testes atualizados:**
  - `src/features/calendar/__tests__/academicYear2027.test.ts` ampliado para validar os 16 módulos de 2027, zero sobreposição de IDs com 2026, ausência de fallback para 2026 e séries disponíveis em disciplinas parciais do EM.

### Etapa 3 — Build #92 (concluída)
- **Reforma visual limpa (anti-AI-slop):**
  - Novo sistema de design tokens em `src/index.css` com fonte única (`Public Sans`), uma cor de ação principal (`--accent-solid`), cor de marcação para seleções no editor (`--mark`), estados (`--success`, `--warn`), `.paper-scope` para folhas A4 e utilitários `.ui-panel`, `.ui-label`, `.ui-input`, `.ui-seg`, `.ui-btn*` e `.ui-notice`.
  - `AppLayout.tsx`, `ThemeToggle.tsx`, `App.tsx` e `index.html`: cabeçalho simplificado com abas sublinhadas, remoção da faixa tricolor/serifas/jargões (`Ateliê Editorial`, `Estúdio 01/02`, `Colofão`, `Prancheta`), declaração de `CALENDAR_SUMMARY` em `App.tsx` e rodapé direto.
  - Painéis de planejamento (`CurriculumSelectorPanel.tsx`, `AvailableLessonsPanel.tsx`, `CustomWeeksAccordion.tsx`) e barra de visualização A4 (`DocumentFrame.tsx`): hierarquia calma com um único botão primário por tela, controles segmentados acessíveis (`aria-pressed`) e `.paper-scope` na folha simulada.
  - Modais (`WelcomePixModal.tsx`, `GeminiAlertModal.tsx`, `MarginSettingsModal.tsx`, `UpdateInfoModal.tsx`, `ConfirmModal.tsx`): alinhados ao novo sistema de tokens, com textos objetivos e suporte completo a tema claro/escuro.
  - Área de templates (`TemplateFillerWorkspace.tsx`, `TagBlockPalette.tsx`, `TemplateTagGuideModal.tsx`, `planPeriodicityEngine.ts`): remoção de cores saturadas conflitantes e de rótulos numerados/jargões artificiais, preservando toda a lógica e formatação nativa `.docx`/`.xlsx`.

---

## 2. Disciplinas oficiais integradas em 2027 (FGB)

| Segmento | Disciplina | Arquivo | Aulas | Anos / Séries |
| :--- | :--- | :--- | ---: | :--- |
| Anos Finais | Matemática | `src/data/matematicaEF2027Data.ts` | 460 | 6º ao 9º Ano |
| Anos Finais | Língua Portuguesa | `src/data/portuguesEF2027Data.ts` | 368 | 6º ao 9º Ano |
| Anos Finais | Ciências | `src/data/cienciasEF2027Data.ts` | 322 | 6º ao 9º Ano |
| Anos Finais | Geografia | `src/data/geografiaEF2027Data.ts` | 230 | 6º ao 9º Ano |
| Anos Finais | História | `src/data/historiaEF2027Data.ts` | 230 | 6º ao 9º Ano |
| Anos Finais | Educação Física | `src/data/educacaoFisicaEF2027Data.ts` | 224 | 6º ao 9º Ano |
| Ensino Médio | Matemática | `src/data/matematicaEM2027Data.ts` | 280 | 1ª à 3ª Série |
| Ensino Médio | Língua Portuguesa | `src/data/portuguesEM2027Data.ts` | 276 | 1ª à 3ª Série |
| Ensino Médio | Física | `src/data/fisicaEM2027Data.ts` | 138 | 1ª à 3ª Série |
| Ensino Médio | Língua Inglesa | `src/data/inglesEM2027Data.ts` | 138 | 1ª à 3ª Série |
| Ensino Médio | Educação Física | `src/data/educacaoFisicaEM2027Data.ts` | 112 | 1ª à 3ª Série |
| Ensino Médio | Biologia | `src/data/biologiaEM2027Data.ts` | 92 | 1ª e 2ª Série |
| Ensino Médio | Química | `src/data/quimicaEM2027Data.ts` | 92 | 1ª e 2ª Série |
| Ensino Médio | Arte | `src/data/arteEM2027Data.ts` | 46 | 1ª Série |
| Ensino Médio | Filosofia | `src/data/filosofiaEM2027Data.ts` | 46 | 1ª Série |
| Ensino Médio | Sociologia | `src/data/sociologiaEM2027Data.ts` | 46 | 2ª Série |

---

## 3. Disciplinas e categorias pendentes em 2027

Estes itens **não** fazem fallback para 2026 e exibem o aviso **“Sistema sendo atualizado em breve”**:

- **Anos Finais — FGB:** Língua Inglesa, Arte.
- **Ensino Médio — FGB:** História, Geografia.
- **Outras categorias (EF e EM):** Parte Diversificada, Itinerários Formativos, Ensino Técnico.
- **Séries parciais no Ensino Médio (2027):**
  - Arte: disponível apenas na `1ª Série` (aviso na 2ª/3ª).
  - Filosofia: disponível apenas na `1ª Série` (aviso na 2ª/3ª).
  - Sociologia: disponível apenas na `2ª Série` (aviso na 1ª/3ª).
  - Biologia: disponível na `1ª Série` e `2ª Série` (aviso na 3ª).
  - Química: disponível na `1ª Série` e `2ª Série` (aviso na 3ª).

---

## 4. Arquivos-chave modificados

- `src/data/curriculumData.ts`
- `src/features/curriculum/curriculumMappers.ts`
- `src/features/planning/planGenerator.ts`
- `src/components/planning/AvailableLessonsPanel.tsx`
- `src/components/planning/CurriculumSelectorPanel.tsx`
- `src/components/templates/TemplateFillerWorkspace.tsx`
- `src/App.tsx`
- `src/features/calendar/__tests__/academicYear2027.test.ts`
- `src/buildInfo.json` (`buildNumber: 91`)

---

## 5. Estado de verificação e próximos passos

- **Verificação estática (PowerShell):** aprovada com `TOTAL_ERRORS=0` (remoção de `.tmp_pdfs_2027/`, `buildInfo.json` em `#91`, importação e ligação dos 16 módulos `*2027Data.ts` sem `otherSubjectsCurriculumData` em `curriculumData2027`, zero IDs duplicados / `\uFFFD` / erros de escape e balanceamento de `{}` e `()` nos 8 arquivos principais modificados).
- **Validação em Node.js (`v26.15.1` / Build `#93`):** concluída com sucesso após correção de 2 erros de tipagem (`Object.values` -> `Object.keys`) em `src/components/templates/TemplateFillerWorkspace.tsx`:
  - `npm.cmd run lint` (`tsc --noEmit`): **0 erros**.
  - `npm.cmd test` (`vitest run`): **8/8 arquivos e 47/47 testes aprovados** (3,99s).
  - `npm.cmd run build`: **aprovado** (`buildInfo.json` incrementado para `#93`, bundle Vite + `dist/server.cjs`).

### Próximos passos sugeridos
1. Enviar os PDFs restantes de 2027 quando disponíveis: **Língua Inglesa (EF)**, **Arte (EF)**, **História (EM)**, **Geografia (EM)**, além de **Parte Diversificada**, **Itinerários Formativos** e **Ensino Técnico**.
2. Em um ambiente com Node.js instalado, executar `npm install`, `npm test` e `npm run build` para validar a compilação TypeScript e a suíte de testes Vitest.
