# STATE — figma-elementor-fidelity

> **Convenção deste arquivo:** só fato vivo — o que é verdade hoje e o que está
> aberto. Histórico de como chegamos aqui vive no `git log`. Ao fechar uma
> pendência, apague-a daqui (o commit registra); se ela deixou algo ainda por
> fazer, promova essa linha para Pendências. Nunca seção "Resolvidas"/"Feito"
> (o CI barra). Limite: ~150 linhas.

## Status

- **Fase:** 0.1.0 em construção. Skill, captura e medição prontas; design da demo aprovado; demo montada no Elementor e medida sem diferença nas duas larguras; README escrito. Falta abrir o repo e testar a instalação.
- **No ar:** nada ainda.

## Decisões

- Conteúdo público em inglês. `CLAUDE.md` e `STATE.md` em português (regras base).
- Tolerância de 2 px em caixas e espaços; tipografia e cor iguais; desvio maior só com motivo anotado.
- `demo/home.json` e `demo/results/` são gerados (`demo/build/`); nunca editar à mão.
- Sem telemetria, conta externa ou dependência npm de runtime.
- A versão se repete em `plugin.json`, `marketplace.json`, `SKILL.md` e `CHANGELOG.md`; o teste barra divergência.

## Pendências

- [ ] **Liberar o GitHub Actions**: o CI não inicia por pagamento ou limite de gasto da conta → https://github.com/settings/billing | trava: merge dos PRs | [humano]
- [ ] **Criar no Local o site vazio** `figma-fidelity-check` | trava: importar `demo/home.json` num WordPress limpo, o que também exige o repo público | [humano]

<!-- Formato: - [ ] **Ação exata** → link direto | trava: … | [humano] se só o Flávio fecha -->
