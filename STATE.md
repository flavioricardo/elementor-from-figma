# STATE — elementor-from-figma

> **Convenção deste arquivo:** só fato vivo — o que é verdade hoje e o que está
> aberto. Histórico de como chegamos aqui vive no `git log`. Ao fechar uma
> pendência, apague-a daqui (o commit registra); se ela deixou algo ainda por
> fazer, promova essa linha para Pendências. Nunca seção "Resolvidas"/"Feito"
> (o CI barra). Limite: ~150 linhas.

## Status

- **Fase:** 0.2.1 pronta (nome trocado de `figma-elementor-fidelity` em 2026-12-15). Instalação por plugin e por `npx skills` e importação da demo num WordPress limpo conferidas em 2026-12-15.
- **No ar:** https://github.com/flavioricardo/elementor-from-figma (público).

## Decisões

- Conteúdo público em inglês. `CLAUDE.md` e `STATE.md` em português (regras base).
- Tolerância de 2 px em caixas e espaços; tipografia e cor iguais; desvio maior só com motivo anotado.
- `demo/home.json` e `demo/results/` são gerados (`demo/build/`); nunca editar à mão.
- Sem telemetria, conta externa ou dependência npm de runtime.
- A versão se repete em `plugin.json`, `marketplace.json`, `SKILL.md` e `CHANGELOG.md`; o teste barra divergência.

## Pendências

- [ ] **Testar `localwp-wp.sh` em macOS ou Linux** com LocalWP | trava: tirar o aviso dos limites do README

<!-- Formato: - [ ] **Ação exata** → link direto | trava: … | [humano] se só o Flávio fecha -->
