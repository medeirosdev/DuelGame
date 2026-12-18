/* ==========================================================================
   Provocações: cartas com história trocam uma frase na primeira vez que se
   encontram na luta. A primeira linha é sempre de quem puxou a briga.
   ========================================================================== */

const RIVALS = [
  ['floquinho', 'tuba', [['tuba', 'Chegou a hora, Floco. Cadê sua coleira?'], ['floquinho', 'Au. (Tradução: sai da minha piscina.)']]],
  ['daniel', 'atm', [['atm', 'Seu deploy derrubou o meu fechamento de mês.'], ['daniel', 'Na minha máquina funcionava.']]],
  ['joao', 'lordv', [['lordv', 'Vejo trevas no seu futuro… e na sua tabela.'], ['joao', 'Esse ano o Vasco sobe, majestade!']]],
  ['medeiros', 'paulo', [['paulo', 'Medeiros, você bateu o ponto hoje?'], ['medeiros', 'Vou bater é em você, chefe.']]],
  ['thiago', 'anderson', [['anderson', 'Esse teu poste aí é 110 ou 220?'], ['thiago', 'Põe a mão que você descobre.']]],
  ['aoki', 'econogui', [['econogui', 'Água está cara. Posso taxar a sua?'], ['aoki', 'Taxa essa onda aqui.']]],
  ['leo', 'thiago', [['thiago', 'Fio desencapado contra kimono. Quer mesmo?'], ['leo', 'O mestre ensinou: não encoste no poste.']]],
  ['alexlei', 'daniel', [['alexlei', 'Meu robô já corrigiu todos os seus bugs.'], ['daniel', 'Então por que ele está chorando?']]],
  ['altieres', 'medeiros', [['altieres', 'Esse celular é novo? Cuidado que ele esquenta.'], ['medeiros', 'Pega essa bola de fogo e carrega aí.']]],
  ['lucas', 'aoki', [['lucas', 'Parceiro, dá pra surfar nessa tua onda?'], ['aoki', 'Dá. Até ela quebrar em cima de você.']]],
  ['atm', 'paulo', [['paulo', 'Entidade, essa nota está sem centro de custo.'], ['atm', 'EU SOU O CENTRO DE CUSTO.']]],
  ['lordv', 'floquinho', [['lordv', 'Só cabe um rei nesta arena, bichinho.'], ['floquinho', 'Au! (Tradução: concordo, pode ir.)']]],
  ['joao', 'paulo', [['joao', 'Paulo, hoje tem jogo, libera mais cedo?'], ['paulo', 'Se ganhar de mim, libero. Não vai liberar.']]],
  ['leo', 'aoki', [['aoki', 'Faixa branca ainda, Leo?'], ['leo', 'Vem ver de perto, 青木.']]],
  ['econogui', 'lordv', [['lordv', 'Mortal, curve-se ao Rei das Sombras.'], ['econogui', 'Sombra paga IPTU?']]],
  ['anderson', 'daniel', [['anderson', 'Essa fonte de 500 W não aguenta teu código.'], ['daniel', 'Nem você aguenta minha code review.']]],
  ['altieres', 'alexlei', [['alexlei', 'Meu drone filma tudo. Sorria.'], ['altieres', 'Filma em 4K? O meu filma e explode.']]],
  ['jhonfla', 'mrpalmeiras', [['mrpalmeiras', 'Senhor Flamengo, quantos mundiais mesmo?'], ['jhonfla', 'Pergunta pra arquibancada, que ela canta pra você.']]],
  ['kaio', 'lucio', [['lucio', 'Você continua sendo o mais forte, Kaio?'], ['kaio', 'Continuo. Pergunta pra sua coleção inteira.']]],
  ['medeiros-ult', 'medeiros', [['medeiros', 'Quem é você? Por que tem a minha cara?'], ['medeiros-ult', 'Eu sou você depois de encostar no Onyx.']]],
  ['sinuca', 'econogui', [['econogui', 'Aposta quanto nessa partida?'], ['sinuca', 'A sua carteira e a bola 8.']]],
  ['medeiros-ult', 'kaio', [['kaio', 'Gravidade contra infinito. Quer mesmo?'], ['medeiros-ult', 'Tudo cai, Kaio. Até você.']]],
  ['lucas', 'tuba', [['tuba', 'Skate não corre na água, garoto.'], ['lucas', 'E tubarão não sobe na rampa.']]],
];

/* Existe história entre a e b? Devolve { id, lines: [[quem, fala], …] }. */
export function rivalry(a, b) {
  const r = RIVALS.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return r ? { id: `${r[0]}-${r[1]}`, lines: r[2] } : null;
}
