# InterCursos Arena

Aplicativo web para gestão de campeonatos intercursos da faculdade.

## Funcionalidades

- Cadastro de atletas com curso, matrícula, contato e modalidade.
- Perfil ampliado de atleta com CPF, nascimento, gênero, semestre, status e aceite de regulamento.
- Aprovação administrativa de atleta pelo Organizador.
- Página institucional com apresentação do InterCursos e escolha de perfil.
- Tela de login/cadastro para Atleta, Diretor de Esportes e Organizador.
- Perfil Atleta: confirmação de convites depois do cadastro/login.
- Perfil Diretor de Esportes: visualização dos atletas da própria atlética, cadastro/edição de times próprios e convite por matrícula.
- Perfil do Diretor de Esportes para atualizar nome, e-mail, contato e senha.
- Perfil Organizador: visualização geral dos atletas, criação e edição de campeonatos.
- Aba `Atléticas` para cadastro das atléticas participantes, vínculo do Diretor de Esportes e bloqueio de exclusão quando há atletas ou times vinculados.
- Aprovação de times na aba `Times`, separada do cadastro de atléticas.
- Controle central de permissões para os papéis Atleta, Diretor de Esportes e Organizador.
- Aprovação de times pelo Organizador antes de liberar o sorteio.
- Técnico tratado como informação do time, sem login próprio.
- Criação de campeonatos com data de início, prazo limite de inscrições, modalidades digitáveis, tamanho dos grupos e edital anexado.
- Inscrição de times por responsável, curso, campeonato, modalidade e matrículas indicadas.
- Bloqueio de atleta duplicado em dois times da mesma modalidade no mesmo campeonato.
- Bloqueio de novas inscrições após o prazo limite do campeonato.
- Bloqueio de sorteio enquanto as inscrições ainda estiverem abertas.
- Confirmação de inscrição pela conta do atleta usando a matrícula da faculdade.
- Sorteio automático de grupos.
- Geração de confrontos da fase de grupos com ordem balanceada para reduzir jogos seguidos do mesmo time.
- Chave eliminatória gerada somente após todos os placares da fase de grupos.
- Lançamento de placares no mata-mata, cálculo de vencedor e avanço automático até o campeão.
- Suporte a avanços diretos no mata-mata quando o número de classificados não fecha potência de 2.
- Regras de sorteio separadas em módulo próprio com testes básicos.
- Regras de classificação separadas em módulo próprio com cálculo de pontos, vitórias, saldo e pontos feitos.
- Regras de chaveamento separadas em módulo próprio com testes básicos.
- Regras de atletas separadas em módulo próprio com validação de CPF, matrícula, e-mail, aprovação e duplicidade em modalidade.
- Lançamento de placares na fase de grupos com atualização automática da classificação.
- Dados de exemplo ampliados com 23 times/atletas distribuídos entre Futsal, Vôlei, Basquete e Handebol.
- Persistência local no navegador via `localStorage`.

## Como abrir

O app é estático. Você pode abrir o arquivo `index.html` diretamente ou servir a pasta:

```bash
python3 -m http.server 4173
```

Depois acesse:

```text
http://localhost:4173
```

## Contas de exemplo

Ao clicar em `Carregar exemplo`, o app cria usuários para teste:

- Atleta: `atleta@faculdade.edu` / `123456`
- Diretor de Esportes: cada atlética recebe um login próprio, como `diretor.arquitetura@faculdade.edu` / `123456`
- Organizador: `organizador@faculdade.edu` / `123456`

## Arquivos

- `index.html`: estrutura da aplicação.
- `styles.css`: layout responsivo e visual.
- `app.js`: cadastro, persistência, sorteio e chaveamento.
- `src/lib/permissions.js`: papéis oficiais, permissões e compatibilidade com nomes antigos.
- `src/lib/permissions.test.mjs`: testes básicos de permissões.
- `src/features/sorteio/tournamentRules.js`: regras puras de sorteio, grupos, jogos e chaveamento inicial.
- `src/features/sorteio/tournamentRules.test.mjs`: testes básicos da regra de sorteio.
- `src/features/classificacao/standings.js`: cálculo de classificação por grupo.
- `src/features/classificacao/standings.test.mjs`: testes básicos da classificação.
- `src/features/chaveamento/knockout.js`: geração do mata-mata, placares eliminatórios, avanço de fases e campeão.
- `src/features/chaveamento/knockout.test.mjs`: testes básicos do chaveamento.
- `src/features/atletas/athleteModel.js`: modelo normalizado do perfil do atleta e status.
- `src/features/atletas/athleteRules.js`: validações e regras de elegibilidade de atletas.
- `src/features/atletas/athleteRules.test.mjs`: testes básicos do módulo de atletas.
- `src/features/times/teamRules.js`: regras de acesso, edição e aprovação de times.
- `src/features/times/teamRules.test.mjs`: testes básicos das regras de times.

## Testes

```bash
node src/lib/permissions.test.mjs
node src/features/sorteio/tournamentRules.test.mjs
node src/features/classificacao/standings.test.mjs
node src/features/chaveamento/knockout.test.mjs
node src/features/atletas/athleteRules.test.mjs
node src/features/atletas/athleteDocuments.test.mjs
node src/features/atletas/athleteEligibility.test.mjs
node src/features/times/teamRules.test.mjs
```
