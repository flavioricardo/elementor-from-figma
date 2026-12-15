# STATE — figma-elementor-fidelity

> **Convenção deste arquivo:** só fato vivo — o que é verdade hoje e o que está
> aberto. Histórico de como chegamos aqui vive no `git log`. Ao fechar uma
> pendência, apague-a daqui (o commit registra); se ela deixou algo ainda por
> fazer, promova essa linha para Pendências. Nunca seção "Resolvidas"/"Feito"
> (o CI barra). Limite: ~150 linhas.

## Status

- **Fase:** 0.1.0 em construção. Skill, captura e medição prontas; design da demo aprovado; faltam montar a demo no Elementor e o README.
- **No ar:** nada ainda.

## Decisões

- Conteúdo público em inglês. `CLAUDE.md` e `STATE.md` em português (regras base).
- Tolerância de 2 px em caixas e espaços; tipografia e cor iguais; desvio maior só com motivo anotado.
- Sem telemetria, conta externa ou dependência npm de runtime.
- A versão se repete em `plugin.json`, `marketplace.json`, `SKILL.md` e `CHANGELOG.md`; o teste barra divergência.

## Pendências

- [ ] **Liberar o GitHub Actions**: o CI não inicia por pagamento ou limite de gasto da conta → https://github.com/settings/billing | trava: merge dos PRs | [humano]
- [ ] **Criar no Local os sites** `figma-fidelity-demo` e `figma-fidelity-check` | trava: montagem da demo | [humano]
- [ ] **Testar o aviso de buscadores de `migration-audit.php`** num site real, com a opção ligada e desligada | trava: site da demo no Local

<!-- Formato: - [ ] **Ação exata** → link direto | trava: … | [humano] se só o Flávio fecha -->
