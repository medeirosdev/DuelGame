# DuelGame

**Duelo dos Parças**: jogo de cartas 3D no navegador, com batalhas 1x1 entre os amigos. Cada carta vira um lutador 3D com o rosto da foto, poderes exagerados (raios, meteoros, tsunami, um carro voando…), itens equipáveis e X1 online.

```bash
cd jogo
npm start          # http://localhost:8765/jogo/
npm run online     # também gera um link público para jogar com um amigo
```

Precisa só do Node.js 18+. Regras, personagens, itens e como adicionar amigos estão em [jogo/README.md](jogo/README.md).

- `jogo/`: o jogo (HTML, CSS, JavaScript e Three.js) e o servidor.
- `Photos/`: as fotos usadas nas cartas.
