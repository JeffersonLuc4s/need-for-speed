// História da campanha: elenco e cenas curtas por gatilho. Cada cena aparece uma vez só.
// Gatilhos: 'inicio', 'evento:<id>' (1ª vitória), 'cap:<n>' (capítulo aberto), 'meio:<n>' (metade das vitórias), 'chefe:<n>' (desafio liberado),
// 'perdeu:<n>', 'venceu:<n>', 'primeira:<coisa>', 'fim', 'ronda'.
import { RIVALS } from './rivals.js';

const person = (name, role, color) => ({ name, role, color });
export const CAST = {
  tonho: person('Tonho', 'Dono da garagem', '#ffb020'),
  lia: person('Lia', 'Rádio Contramão, 88,1 FM', '#39d5ff'),
  brandao: person('Delegada Brandão', 'Delegacia de Trânsito', '#7fa0c8'),
  jornal: person('Diário Rubro', 'Jornal', '#c4bfb3'),
  central: person('Central', 'Rádio da polícia', '#7fa0c8'),
  ...Object.fromEntries(RIVALS.map(r => [r.id, person(r.nick, r.role, r.color)])),
};

const list = [];
/** Falas em texto: 'quem/humor: fala'. */
const scene = (id, when, kind, title, place, ...lines) => list.push({ id, when, kind, title, place, lines: lines.map(l => { const i = l.indexOf(': '), [who, mood] = l.slice(0, i).split('/'); return { who, mood: mood || 'neutro', text: l.slice(i + 2) }; }) });
const cena = (id, when, title, place, ...l) => scene(id, when, 'cena', title, place, ...l), sms = (id, when, title, ...l) => scene(id, when, 'sms', title, 'Celular', ...l);
const jornal = (id, when, ...l) => scene(id, when, 'jornal', 'Diário Rubro', 'Banca da Matriz', ...l.map(t => 'jornal: ' + t)), radio = (id, when, title, ...l) => scene(id, when, 'radio', title, 'Rádio Contramão, 88,1 FM', ...l);
const GAR = 'Garagem do Tonho';

// ---------- Prólogo ----------
cena('inicio-1', 'inicio', 'Motor frio', GAR,
  'tonho/serio: Você é quem respondeu o anúncio? “Precisa-se de motorista, não precisa ter carro, precisa ter juízo.” Veio pela primeira parte, né?',
  'tonho: Aquele Pardal ali é emprestado. Emprestado quer dizer que volta. Inteiro quer dizer inteiro.',
  'tonho: Tem um carburador nessa sacola. O cliente mora no alto da Ladeira do Padre e está com pressa. Vai.');
radio('inicio-2', 'inicio', 'Alguém no seu ouvido',
  'lia/sorriso: Alô, Pardal vermelho. O rádio do Tonho pega a minha frequência e, agora, a minha frequência pega você.',
  'lia: Sou a Lia, da Contramão, oitenta e oito e um. Emissora fora do dial, fora da lei e, hoje, fora de assunto.',
  'lia: Eu enxergo a cidade daqui de cima. Você dirige, eu aviso. Combinado? Ótimo. Vira à direita. Não agora.');
cena('pro-1', 'evento:c00-e01', 'Entrega feita', GAR,
  'tonho/surpresa: Já? O cliente ligou. Disse que o carburador chegou antes de ele desligar o telefone.',
  'tonho: Uns conhecidos dão volta na Vila no fim da tarde. Nada sério. Vai lá esticar as pernas do carro.');
cena('pro-2', 'evento:c00-e03', 'A parede', GAR,
  'tonho/serio: Não encosta aí. Essa parede tem tinta fresca desde 1989.',
  'tonho: Doze nomes. A Dúzia Rubra. Quem quer subir, vence o de baixo e pinta o próprio nome por cima. Regra simples, conta de funilaria alta.',
  'tonho: O primeiro? O primeiro não tem nome. Ninguém sabe de quem é. Agora varre esse chão.');
radio('pro-3', 'evento:c00-e05', 'Poeira baixa',
  'lia/sorriso: Perdeu eles! Primeira sirene a gente nunca esquece. A segunda também não, mas aí já é por causa da multa.',
  'lia: Fica sabendo: a delegada Brandão anota tudo num caderninho. Você acabou de ganhar uma linha nele.');
cena('pro-4', 'evento:c00-e06', 'Dois toques de farol', 'Avenida das Palmeiras',
  'lia/surpresa: Segunda... não, você chegou em prim... Espera. Tem alguém atrás de você. Sem lanterna.',
  'fantasma/oculto: (um Imperador preto passa a duzentos, pisca o farol duas vezes e some no fim da avenida)',
  'lia/tenso: ... Desculpa, o rádio caiu. O que foi que eu perdi?');
cena('pro-5', 'evento:c00-e06', 'Você não viu nada', GAR,
  'tonho/serio: Preto? Imperador? Sem placa? Não. Você viu um táxi.',
  'tonho: Sete anos que aquele carro é o número um. Ninguém chegou perto o bastante para reclamar.',
  'tonho: Quer saber de quem é? Tem doze nomes na parede. Começa de baixo. O Troco entrega pizza na Vila.');

// ---------- 1. Troco ----------
sms('c1-a', 'cap:1', 'Mensagem do Troco', 'troco/provocacao: oi aqui eh o troco, 12o da lista. fiquei sabendo q vc entrega carburador',
  'troco/provocacao: eu entrego pizza. vamo ver qual dos dois chega quente', 'troco/sorriso: ps: vc ainda deve 2 reais da calabresa de ontem');
radio('c1-b', 'meio:1', 'Boletim das onze',
  'lia: Trânsito bom na Matriz, ruim na Ladeira e péssimo para quem apostou contra o Pardal vermelho.',
  'lia/sorriso: Dica de bastidor: antes de encarar alguém da lista, deixe a polícia te ver e não te alcançar. É o nosso cartório. Reconhece firma.');
cena('c1-c', 'chefe:1', 'Encontro marcado', 'Pizzaria Dois Irmãos',
  'troco/provocacao: Três entregas. Quem fizer duas na frente leva a vaga. O trajeto eu sei de olho fechado. Literalmente, uma vez eu dormi.',
  'lia: Ele é rápido na rua estreita e preguiçoso na reta. Pizza não gosta de vento.');
cena('c1-d', 'venceu:1', 'Doze', GAR,
  'troco/derrota: Quarenta e oito, quarenta e nove... pronto. Cinquenta. Confere aí.', 'tonho/surpresa: Ele pagou tudo em moeda de dez centavos. De novo.',
  'tonho/sorriso: Toma o pincel. Letra de forma, sem frescura. E não pinga no chão.');
jornal('c1-e', 'venceu:1', 'Entregador tem habilitação suspensa', 'Wesley B., 22, foi detido na manhã seguinte a um racha na Vila Esperança. A polícia chegou à casa dele com endereço completo, inclusive o número do fundo.',
  'Perguntada sobre a origem da informação, a delegada Brandão respondeu que “a cidade colabora”.');

// ---------- 2. Professora ----------
cena('c2-a', 'cap:2', 'Chamada', 'Escola Estadual da Matriz',
  'professora/serio: Sente-se. Vi a sua prova contra o Wesley. Foi meu aluno. Nunca entendeu fração, mas sempre entendeu ladeira.',
  'professora: O senhor ou a senhora freia cedo, acelera tarde e, no meio, improvisa. Vamos corrigir isso em onze lições.');
sms('c2-b', 'meio:2', 'Mensagem da Professora', 'professora: Boa noite. Sua última largada levou 0,4 s além do necessário. Segue anexo um gráfico.', 'professora: O celular não envia gráfico. Considere-o enviado.');
cena('c2-c', 'chefe:2', 'Prova final', 'Praça da Matriz',
  'professora/provocacao: Três questões. Vale nota. Quem colar, eu vejo. Quem bater, eu ouço.', 'lia: Ela não erra frenagem. Mas em vinte e seis anos ninguém copiou a trajetória dela. Fica a ideia.');
cena('c2-d', 'venceu:2', 'Onze', GAR,
  'professora/sorriso: Seis e meio. É a maior nota que dei desde 1994.', 'professora/serio: Uma observação fora da matéria: o Wesley foi detido às sete da manhã. Eles sabiam o endereço. Crianças não adivinham endereço.');
jornal('c2-e', 'venceu:2', 'Professora leva advertência por corrida ilegal', 'Dalva S. recebeu a visita da polícia durante o conselho de classe. Segundo testemunhas, corrigiu a grafia do mandado antes de assinar.',
  'É o segundo caso em um mês. Nos dois, houve denúncia anônima, por escrito, em papel de boa qualidade.');

// ---------- 3. Faísca ----------
cena('c3-a', 'cap:3', 'Pista sem avião', 'Aeroclube do Campo Velho',
  'faisca/provocacao: Tá vendo a torre? Eu religuei a luz dela semana passada. Ninguém pediu. Ninguém pagou. Fica bonito, né?',
  'faisca: Aqui se corre em linha reta. Curva é para quem tem dúvida.');
radio('c3-b', 'meio:3', 'Chiado',
  'lia: Hoje a Contramão toca pedidos. O seu Ananias pediu silêncio. Atendido.', 'lia/sorriso: Brincadeira. Olha, o povo está repetindo o seu nome no posto. Alguns com carinho.');
cena('c3-c', 'chefe:3', 'Alta-tensão', 'Cabeceira da pista',
  'faisca/provocacao: Três. Dois. Eu já fui.', 'lia/tenso: Troca no ponto e não olha para o lado. Se olhar, você vai ver a placa dela.');
cena('c3-d', 'venceu:3', 'Dez', GAR,
  'faisca/surpresa: Dez anos trocando fusível e quem queima sou eu.', 'tonho: O Nando também largava assim, meio segundo antes de todo mundo. E nunca queimou uma.',
  'tonho/tenso: ... Ninguém. Um cliente antigo. Passa a chave treze.');
cena('c3-e', 'venceu:3', 'O lugar vazio', GAR,
  'lia: Curiosidade: por que tem uma vaga coberta com lona no fundo da oficina, se não tem carro embaixo?', 'tonho/serio: Porque tem mancha de óleo, e mancha de óleo fresca assusta o cliente.',
  'lia/sorriso: Fresca, Tonho?', 'tonho/raiva: Modo de falar. Desliga esse rádio.');

// ---------- 4. Domingo ----------
cena('c4-a', 'cap:4', 'Ponto inicial', 'Terminal do Morro',
  'domingo/sorriso: Sobe, sobe, tem lugar. Trinta e um anos na 407 e nunca precisei de buzina. Só de olhar no retrovisor.',
  'domingo/serio: Antes de correr: a Jéssica foi presa hoje cedo. Você venceu, ela caiu. Igual aos outros dois. Reparou?');
jornal('c4-b', 'cap:4', 'Eletricista detida; bairro fica seis horas sem luz', 'Jéssica M. foi presa em cima de um poste. A companhia elétrica lamentou não ter outra funcionária que saiba religar o bairro.',
  'Moradores levaram velas à delegacia. A delegada disse que não era esse tipo de vigília.');
sms('c4-c', 'meio:4', 'Número privado', 'brandao/serio: Boa noite. Delegada Brandão. Terceiro envelope este mês, terceira prisão. Obrigada pela colaboração.',
  'brandao: Se não foi você quem mandou, melhor ainda: quer dizer que tem alguém te usando. Pense nisso parado no sinal vermelho.');
cena('c4-d', 'chefe:4', 'Última viagem', 'Estrada da Sentinela',
  'domingo: Eu podia não correr. Todo mundo que perde para você amanhece com a polícia no portão.', 'domingo/sorriso: Mas nunca deixei passageiro no ponto. Vamos.');
cena('c4-e', 'venceu:4', 'Nove', GAR,
  'domingo/derrota: Pode pintar seu nome. Só me faz um favor: amanhã de manhã, passa na minha rua. Se tiver viatura, buzina duas vezes.',
  'tonho/serio: Seu Otávio foi quem ensinou metade desta cidade a dirigir. Se prenderem ele, acabou a brincadeira.');
jornal('c4-f', 'venceu:4', 'Aposentado é preso; passageiros protestam', 'Quarenta pessoas ocuparam a delegacia em pé, segurando na barra, até a soltura de Otávio D., 63.',
  'Pichação no muro do Fórum: “QUEM CORRE COM O PARDAL ACORDA COM A POLÍCIA”.');

// ---------- 5. Pixel ----------
cena('c5-a', 'cap:5', 'Ficha única', 'Fliperama Arcádia',
  'pixel/serio: Nove, dez, onze e doze foram em cana depois de perder para você. Aqui a gente chama isso de padrão de chefe.',
  'pixel/provocacao: O bairro todo acha que você é dedo-duro. Eu acho que é coincidência demais para alguém tão burro. Sem ofensa.',
  'pixel: Ganha o respeito do bairro e eu corro. Uma ficha. Sem continue.');
radio('c5-b', 'cap:5', 'Sobre o boato',
  'lia/raiva: Aqui é a Contramão, e hoje não tem música. Tem gente chamando o meu ouvinte de dedo-duro.', 'lia/serio: Ouvinte meu não entrega ninguém. Entrega carburador. Quem tiver prova, ligue. Quem não tiver, corra.');
sms('c5-c', 'meio:5', 'Mensagem do Troco', 'troco: o povo ta falando mal de vc no grupo. eu defendi', 'troco: falei q dedo duro cobra em dinheiro e vc ta sempre sem', 'troco/sorriso: de nada');
cena('c5-d', 'chefe:5', 'Segundo jogador', 'Rua do Fliperama',
  'pixel/provocacao: Três fases. Se perder, a tela diz “tente outra vez”, mas é só por educação.', 'lia: Ela corre de lado até para estacionar. Aproveita: por dentro sempre sobra um carro de espaço.');
cena('c5-e', 'venceu:5', 'Oito', 'Fliperama Arcádia',
  'pixel/sorriso: Beleza. Você não é dedo-duro. Dedo-duro não faz a Arcádia por fora no molhado.',
  'pixel/serio: Eu sumo antes de amanhecer. Se a polícia vier, vai achar uma máquina de garra e três bichos de pelúcia.', 'pixel: Procura o Maresia. Ele guarda foto de tudo que passa na Beira-Mar.');
jornal('c5-f', 'venceu:5', 'Polícia invade fliperama e encontra máquina de garra', 'O quinto envelope anônimo levou os agentes a um estabelecimento vazio. Um investigador ganhou um pinguim de pelúcia após onze tentativas.',
  'A proprietária, Camila P., não foi localizada. O recorde dela, sim.');

// ---------- 6. Maresia ----------
cena('c6-a', 'cap:6', 'Posto quatro', 'Avenida Beira-Mar',
  'maresia/sorriso: Opa. A Pixel ligou. Disse que você é gente boa e péssimo de videogame.', 'maresia: Tenho quatro anos de foto de radar aqui. Todo mundo que passa, eu guardo. É tipo concha, só que crime.',
  'maresia: Corre comigo direito e eu te mostro uma em especial.');
radio('c6-b', 'meio:6', 'Maré alta',
  'lia/sorriso: Temperatura de vinte e seis graus, mar calmo, delegada nem tanto.', 'lia: E para quem perguntou: não, eu não dirijo. Carteira vencida. Desde 98. Próxima pergunta.');
cena('c6-c', 'chefe:6', 'Sem estresse', 'Avenida Beira-Mar',
  'maresia/provocacao: Vai no teu tempo, tá? O meu é um e cinquenta e oito.', 'lia: Não cai na conversa mole. Aquele sorriso tem turbo.');
cena('c6-d', 'venceu:6', 'Sete', 'Posto 4',
  'maresia: Ó a foto. Três da manhã, véspera da prisão da Professora. Um Fulmine cromado parado na frente da delegacia.',
  'maresia/serio: Quem tem um Fulmine em Porto Rubro? Eu conto nos dedos de uma mão de três dedos.',
  'tonho/tenso: Guarda isso. E não mostra para ninguém. Principalmente para quem te vendeu carro.');
jornal('c6-e', 'venceu:6', 'Salva-vidas é preso ao sair do mar', 'Caio N. pediu dois minutos para se secar e a delegada concedeu três. É a quinta prisão após corrida de rua em poucos meses.',
  'Fontes da polícia confirmam: todas as denúncias chegam no mesmo papel creme, com marca-d’água.');

// ---------- 7. Sirene ----------
cena('c7-a', 'cap:7', 'Lacrado', GAR,
  'brandao/serio: Antônio Meireles, a garagem está lacrada por funcionamento irregular, barulho e uma parede que confessa doze crimes.',
  'tonho/raiva: A senhora trocou o óleo aqui em março!', 'brandao: E ficou ótimo. Acompanhe os agentes, por favor.',
  'brandao/serio: Você aí. Chegou outro envelope, desta vez com o endereço de vocês. Eu cumpro mandado. Mas sei ler, e alguém está escrevendo demais.');
sms('c7-b', 'cap:7', 'Mensagem da Lia', 'lia/tenso: levaram o tonho. ele mandou dizer q a porta dos fundos nunca foi lacrada na historia deste pais',
  'lia: a oficina continua funcionando. baixinho', 'lia/serio: sobe a serra. tem uma bombeira q conhece todo mundo. inclusive quem compra papel caro');
radio('c7-c', 'meio:7', 'Neblina',
  'lia/serio: Neblina na serra, visibilidade de vinte metros e um Imperador preto visto no mirante às duas da manhã. Não fui eu que...', 'lia/tenso: Não fui eu que vi. Um ouvinte viu. Segue a programação.');
cena('c7-d', 'chefe:7', 'Chamado', 'Posto do Corvo',
  'sirene/serio: Regra da casa: se você sair da estrada, a corrida para e eu vou te buscar. Depois a gente recomeça.', 'sirene/provocacao: Já aconteceu onze vezes. Nenhuma comigo.');
cena('c7-e', 'venceu:7', 'Seis', 'Mirante do Corvo',
  'sirene/sorriso: Desceu bonito. Agora escuta. Aquele papel creme é timbrado. Hotel Atlântida. Todo laudo de incêndio de lá vinha nele.',
  'sirene/serio: E outra: em noventa e oito eu atendi um chamado na Ponte Rubra. “Imperador preto caiu na baía.” Mergulhamos três dias. Não tinha carro nenhum.',
  'sirene: Nunca teve. Alguém ligou para a gente de um orelhão, chorando. Voz de menina.');
cena('c7-f', 'venceu:7', 'De volta', GAR,
  'tonho/sorriso: Soltaram. Falta de provas e excesso de reclamação do carcereiro. Eu consertei a viatura deles enquanto esperava.',
  'tonho/serio: A Ivone falou da ponte, foi? ... Essa história eu conto quando você chegar no segundo. Antes disso, não.');

// ---------- 8. Guincho ----------
cena('c8-a', 'cap:8', 'Plataforma', 'Auto Socorro Kowalski',
  'guincho/provocacao: Ah, a celebridade. Levei os carros de todos os seus amigos. Cinquenta por cento de desconto no seu, para completar a coleção.',
  'lia/raiva: Ele chega antes da polícia. Toda vez. Antes! Se não é ele quem escreve os envelopes, então quem conta para ele?');
sms('c8-b', 'meio:8', 'Mensagem da Pixel', 'pixel: entrei no computador do guincho. a senha era guincho', 'pixel/serio: ele recebe a ordem de reboque DEZ MINUTOS antes de cada prisao. por fax. do hotel',
  'pixel: ele nao eh o rato. ele eh o taxi do rato');
cena('c8-c', 'chefe:8', 'Contas a pagar', 'Via dos Guindastes',
  'guincho/raiva: Espalhou por aí que eu entrego gente? Eu carrego gente. É diferente. Tem nota fiscal.', 'lia/tenso: Fica longe do para-choque dele. Aquilo ali já foi viga.');
cena('c8-d', 'venceu:8', 'Cinco', 'Galpão 13',
  'guincho/derrota: Tá bom. Cada fax vem com cem reais e uma hora marcada. Nunca vi a cara. Só a letra: bonita, inclinada, de quem assina cheque.',
  'guincho/serio: E um dia veio um diferente: “Quando o Imperador preto cair, quero o carro. Pago qualquer valor.”',
  'tonho/tenso: Então é isso. Ele não quer a lista. Quer quem está em cima dela.');
jornal('c8-e', 'venceu:8', 'Guincho é guinchado', 'Valdir K. teve o próprio caminhão removido por um concorrente. “Trabalho limpo”, admitiu, visivelmente emocionado.',
  'A delegada Brandão informou que desta vez não houve envelope. “Deve ter acabado o papel”, disse.');

// ---------- 9. Meia-Noite ----------
cena('c9-a', 'cap:9', 'Vaga doze', 'Hotel Atlântida',
  'meianoite/sorriso: Boa noite, o Atlântida agradece a preferência. Chave, por favor. Brincadeira: com esse barulho, eu ouvi você chegar ontem.',
  'meianoite: Papel creme? Só a suíte 1201 pede. Um bloco por semana. O hóspede não escreve cartas de amor, isso eu garanto.',
  'meianoite/provocacao: Quer o nome? Corre comigo. Aqui nada sai de graça, só o amendoim.');
radio('c9-b', 'meio:9', 'Pedido de ouvinte',
  'lia: Um ouvinte do Morro pergunta como era correr na época do Nando. Boa pergunta. Vamos de música.',
  'lia/serio: ... Ele largava meio segundo antes e chegava com o braço para fora, batendo na porta. Foi o que me contaram. Vamos de música.');
cena('c9-c', 'chefe:9', 'Onze e quarenta', 'Entrada do Hotel Atlântida',
  'meianoite/provocacao: Tenho vinte minutos. Doze para ganhar de você, oito para achar vaga.', 'lia: Ela conhece todo carro da cidade por dentro. Inclusive o seu. Ela ajustou o seu banco, aliás.');
cena('c9-d', 'venceu:9', 'Quatro', 'Garagem do hotel, 2º subsolo',
  'meianoite/serio: Suíte 1201: Augusto Fontoura. O dono da Rubro Motors. O Cartola. Segundo da lista.',
  'meianoite: Ele banca todas as apostas da Dúzia. E quem vence o número um fica com a parede: decide quem corre, onde, por quanto. É a regra mais velha de todas.',
  'meianoite/tenso: O Cartola não ganha do Fantasma. Então limpou o caminho e deixou subir alguém que ganhasse. Aí ele compra de você. O plano era você.');
sms('c9-e', 'venceu:9', 'Número desconhecido', 'cartola/sorriso: Parabéns pela quarta posição. Vi que pagou seu último carro à vista. Admiro disciplina.',
  'cartola: Quando chegar ao topo, conversamos sobre valores. Até lá, dirija com cuidado. Você é um investimento.');

// ---------- 10. Pole ----------
cena('c10-a', 'cap:10', 'Volta de apresentação', 'Autódromo de Santa Rita',
  'pole/provocacao: Antes de qualquer coisa: sim, sou eu. Pode olhar. O autógrafo é depois da prova, para ter valor de época.',
  'pole: Você chegou longe para quem aprendeu a correr levando peça em sacola. Eu comecei no kart. De ouro. Banhado.');
cena('c10-b', 'meio:10', 'Conversa de sinal', 'Avenida do Autódromo',
  'brandao/serio: Vidro. Obrigada. Não é uma abordagem, é uma coincidência com giroflex.',
  'brandao: Sete envelopes, uma suíte, nenhum crime que eu prove. Aposta não deixa recibo. Mas o doutor guarda tudo numa pasta. Ele adora planilha.',
  'brandao: Se essa pasta caísse do banco de trás de alguém, perto da delegacia, eu estaria olhando para o outro lado. Boa noite. E a lanterna esquerda está queimada.');
cena('c10-c', 'chefe:10', 'Grid', 'Reta dos boxes de Santa Rita',
  'pole/provocacao: Pole position é minha, por tradição. Você larga ao lado, por caridade.', 'lia: Na entrevista ele freia nos cinquenta metros. Na pista, nos setenta. Eu cronometrei. De ouvido.');
cena('c10-d', 'venceu:10', 'Três', 'Boxes de Santa Rita',
  'pole/derrota: Certo. Sem câmera? Sem câmera. O Augusto me paga há três anos para eu não desafiar o Fantasma.',
  'pole: Ele tinha medo de eu ganhar. Não por mim. Porque para mim ele teria que pagar caro.',
  'pole/serio: Você é mais barato. Foi o que ele falou. Eu, no seu lugar, ficava bem caro a partir de hoje.');
jornal('c10-e', 'venceu:10', 'Henrique Lacerda anuncia aposentadoria pela quinta vez', 'O ex-piloto convocou coletiva no estacionamento do autódromo. Compareceram um repórter, um pipoqueiro e o pipoqueiro.',
  'Na Rubro Motors, procura por carros esportivos triplicou. O proprietário agradeceu “ao fenômeno das ruas”.');

// ---------- 11. Cartola ----------
cena('c11-a', 'cap:11', 'Proposta', 'Rubro Motors',
  'cartola/sorriso: Sente-se. Café? Cada carro que você comprou saiu daqui. Cada aposta contra você fui eu que banquei. E a favor também. Eu ganho no ruído.',
  'cartola: Vença o Fantasma, me entregue a parede e diga um número. Eu fecho a lista, abro uma liga. Camarote, patrocínio, credencial.',
  'cartola/serio: Se disser não, eu mesmo corro. E quem perde para mim amanhece com visita. Você já conhece o procedimento.');
radio('c11-b', 'cap:11', 'Resposta no ar',
  'lia/raiva: Recado para o hóspede da 1201: aquela parede foi pintada por um mecânico, um motorista de ônibus e um teimoso chamado Nando.',
  'lia: Não está à venda. Nunca esteve. Faz um fax disso.');
cena('c11-c', 'meio:11', 'A pasta', 'Estacionamento da delegacia',
  'brandao/surpresa: Olha só. Uma pasta no chão. Coluna F: “pagamentos ao guincho”. Coluna G: “papel timbrado”. Ele lançou o suborno como material de escritório.',
  'brandao/sorriso: O juiz assina na segunda. Até lá, o doutor é um homem livre, com um carro muito rápido. Não que eu esteja sugerindo algo.');
sms('c11-d', 'chefe:11', 'Grupo: Dúzia Rubra', 'troco: to vendendo lugar no viaduto p ver vc x cartola. 5 reais com refri', 'professora: “Para ver”, Wesley. E “versus”.',
  'domingo: Boa noite a todos. Como desliga este aparelho', 'sirene/sorriso: Estaremos lá. Todos. Levo extintor.');
cena('c11-e', 'chefe:11', 'Balanço', 'Avenida da Matriz',
  'cartola/provocacao: Última oferta. O seu nome numa placa de bronze, na entrada. Retroiluminada.', 'tonho/raiva: Ele quer pôr a minha parede num shopping. Acaba com esse homem.');
cena('c11-f', 'venceu:11', 'Dois', 'Via Expressa, quilômetro zero',
  'cartola/derrota: Isso é... Quanto? Me diz quanto!', 'brandao/serio: Doutor Augusto? Sonegação, aposta, corrupção de guincheiro. O senhor tem direito a permanecer calado. Todos agradeceríamos.',
  'cartola/raiva: Vocês não entendem! Ninguém sabe quem dirige aquele carro! Vocês vão perder para um fantasma!');
cena('c11-g', 'venceu:11', 'Microfone aberto', 'Via Expressa, quilômetro zero',
  'lia/vitoria: Ganhou! Eu falei! Segundo da lista! Eu vou... espera, eu já te encontro, deixa só eu...',
  'fantasma/oculto: (no rádio, por baixo da voz dela: um V8 ligando. Marcha lenta alta, meio falhada. Você conhece esse ronco.)',
  'lia/tenso: ...', 'lia/tenso: Meu microfone está aberto, né.', 'fantasma/oculto: (dois toques de farol no alto do viaduto. O rádio fica mudo.)');

// ---------- 12. Fantasma ----------
cena('c12-a', 'cap:12', 'A fila do banco', GAR,
  'tonho/derrota: Senta. Eu prometi contar quando você chegasse no segundo.',
  'tonho: O Nando era meu sócio, primeiro da lista e pai da Lia. Todo mundo acha que ele sumiu na Ponte Rubra, a duzentos e quarenta, fugindo da polícia.',
  'tonho/derrota: Ele morreu numa terça-feira, na fila do banco, com a senha 214 na mão. Coração. Dez e meia da manhã.',
  'tonho: Ninguém ia respeitar uma lenda que morreu pagando a conta de luz.');
cena('c12-b', 'cap:12', 'A menina do orelhão', GAR,
  'tonho: Naquela noite a Lia tinha dezenove anos. Pegou o Imperador, porque não sabia fazer outra coisa com aquilo tudo, e deu a volta que ele dava.',
  'tonho: Alguém viu. No outro dia a cidade inteira falava: o Fantasma está vivo. Ela inventou a história da ponte num orelhão e nunca mais conseguiu parar.',
  'tonho/serio: Sete anos segurando esse lugar para ele não cair na mão de um Cartola. Ela te escolheu no primeiro carburador.');
sms('c12-c', 'cap:12', 'Mensagem da Lia', 'lia/tenso: desculpa', 'lia: se eu te entregasse o lugar, nao valia nada. nem p mim nem p vc', 'lia/serio: eu nao vou aliviar. vence quem sobrou e vem me buscar. a frequencia fica contigo');
radio('c12-d', 'evento:c12-e03', 'Direção: Tonho',
  'tonho/tenso: Alô. Alô? Isso aqui está ligado? Câmbio. É... curva. Tem uma curva. Acho que para a direita.',
  'tonho: Como é que ela fazia isso e ainda punha música? Câmbio. Desliga. Não, não desliga. Câmbio.');
cena('c12-e', 'meio:12', 'Coisas que a gente devia ter notado', GAR,
  'pixel/sorriso: O rádio caía toda vez que o Fantasma aparecia. Toda vez! Eu tenho isso anotado desde março.',
  'maresia: Ela sabia o ponto de freada de todo mundo. Achei que era o dom da comunicação.', 'professora: Vinte e seis anos corrigindo prova e não vi a cola. Vou me dar cinco e meio.');
sms('c12-f', 'meio:12', 'Número privado', 'brandao: Sei quem é desde 2001. Caderninho.', 'brandao: No sábado as onze viaturas estarão em manutenção. Todas. Coincidência rara.', 'brandao/serio: Não corram perto do hospital.');
cena('c12-g', 'chefe:12', 'O caminho do Nando', 'Via Expressa, quilômetro zero',
  'tonho/serio: Anel, serra e ponte. Era a volta dele. A cidade inteira está nas passarelas e ninguém está fazendo barulho.',
  'fantasma/oculto: (o Imperador preto encosta ao seu lado. O vidro desce dois dedos.)', 'lia/serio: Sem rádio hoje. Você já sabe o caminho.');
cena('c12-h', 'venceu:12', 'Um', 'Ponte Rubra, amanhecer',
  'fantasma/oculto: (o Imperador para no meio da ponte. O motor apaga. A porta abre.)',
  'lia/derrota: Sete anos. Eu tinha esquecido como é ver esse carro por trás. Nem por trás: de longe.',
  'lia/sorriso: Ele ia gostar de você. Ia fingir que não. Ia reclamar da sua terceira marcha por uma semana.',
  'lia: Toma. A chave é sua. O banco puxa para a esquerda e o rádio só pega uma estação.');

// ---------- Fim e epílogo ----------
jornal('fim-1', 'fim', 'Fantasma é visto em plena luz do dia', 'O lendário Imperador preto atravessou a Ponte Rubra às seis e doze da manhã, devagar, com o braço do motorista para fora, batendo na porta.',
  'A delegada Brandão não comentou. Informou apenas que arquivou um processo de 1998 por “falta de suspeito e excesso de saudade”.', 'Na seção de economia: Rubro Motors vai a leilão. Lance inicial, uma pizza.');
cena('fim-2', 'fim', 'Tinta fresca', GAR,
  'tonho/sorriso: Doze nomes. O de cima é o seu. Capricha, que essa tinta fica.',
  'tonho: A regra diz que a parede é de quem está em cima. Quem corre, onde e por quanto, agora é você quem decide.',
  'lia/provocacao: Minha sugestão: de graça, em qualquer lugar e com mais volume.');
radio('fim-3', 'fim', 'Programação normal',
  'lia/sorriso: Bom dia, Porto Rubro. Aqui é a Contramão, oitenta e oito e um, de microfone aberto. Desta vez de propósito.',
  'lia: O trânsito está bom, o mar está calmo, e tem gente nova no posto perguntando como é que faz para entrar na lista.',
  'lia/sorriso: Eu falei para começar de baixo. A cidade é sua. Vai dar uma volta.');
sms('fim-4', 'fim', 'Uma multa', 'brandao: Segue uma autuação por excesso de velocidade na Ponte Rubra. Data: 14 de maio de 1998. Motorista: Nando.', 'brandao/sorriso: Estava na gaveta. Achei que a família ia gostar de ter. Não precisa pagar.');
cena('ronda-1', 'ronda', 'Nova ronda', GAR,
  'tonho/surpresa: Apagou a parede inteira? De propósito?', 'lia/sorriso: Eles pediram revanche. Todos. E vêm preparados. O Troco comprou um capacete.', 'tonho: Então começa tudo de novo. Varre o chão primeiro.');

// ---------- Derrotas para o chefe ----------
for (const r of RIVALS) if (r.rank > 1) cena(`perdeu-${r.id}`, `perdeu:${13 - r.rank}`, 'Ainda não', 'Linha de chegada', `${r.id}/vitoria: ${r.win[0]}`, `${r.id}/provocacao: ${r.win[1]}`, ...(r.rank % 3 === 0 ? ['lia: Respira. Aperta os parafusos, troca o pneu e volta lá. A vaga não vai a lugar nenhum.'] : []));
cena('perdeu-fantasma', 'perdeu:12', 'Ainda não', 'Ponte Rubra', 'fantasma/oculto: (dois toques de farol. A lanterna some na neblina.)', 'tonho: Ela disse que não ia aliviar. Filha do pai dela. Come alguma coisa e tenta de novo.');

// ---------- Primeiras vezes ----------
cena('p-carro', 'primeira:carro', 'Carro novo', GAR, 'tonho/surpresa: Comprou onde? Na Rubro Motors? Hum. Contou as rodas?', 'tonho: O Pardal você pode guardar ou vender. Eu não fico triste. Fico quieto, que é pior.');
cena('p-peca', 'primeira:peca', 'Mão na graxa', GAR, 'tonho: Regra número um: motor sem freio é só um jeito caro de chegar no muro. Reparte o dinheiro.', 'tonho/sorriso: Regra número dois: não encosta no meu jogo de chaves.');
cena('p-visual', 'primeira:visual', 'Questão de gosto', GAR, 'tonho/serio: Não anda mais rápido.', 'lia/sorriso: Mas perde mais bonito. Eu aprovo.');
radio('p-policia', 'primeira:policia', 'Fuga limpa', 'lia/vitoria: Sumiu! Na rádio deles estão discutindo de quem foi a culpa. Está lindo.', 'lia: Guarda isso: quando perderem você de vista, sai da avenida, apaga o ego e espera.');
cena('p-pego', 'primeira:pego', 'Documento, por favor', 'Delegacia de Trânsito', 'brandao/serio: Multa, pátio, café frio. O pacote completo. Assine aqui e aqui.', 'brandao: O carro você leva. O pátio está cheio e, sinceramente, o seu goteja.');
radio('p-drift', 'primeira:modo:drift', 'De lado', 'lia/sorriso: Anda de lado mais um pouco e eu mando trocar o para-brisa de lugar.', 'lia: Os pontos só entram quando o carro endireita. Emenda uma curva na outra e guarda antes do muro.');
radio('p-arrancada', 'primeira:modo:arrancada', 'Quatrocentos metros', 'lia: Arrancada é isso: dez minutos de conversa para quinze segundos de corrida. Igual a casamento de primo.', 'lia: Solta o giro no verde, troca no verde, respira no fim.');
sms('p-eliminacao', 'primeira:modo:eliminacao', 'Mensagem do Troco', 'troco: vi a eliminacao. o ultimo ficou comendo pastel com a gente', 'troco/sorriso: ngm precisa chegar em 1o toda volta. so nao pode chegar em ultimo');
radio('p-radar', 'primeira:modo:radar', 'Sorria', 'lia: A prefeitura jura que o radar é educativo. Hoje você ensinou bastante coisa para ele.', 'lia/sorriso: Vale a soma. Chega embalado em cada um e freia depois da foto, nunca antes.');
sms('p-pedagio', 'primeira:modo:pedagio', 'Número privado', 'guincho: vi vc passando nas cancela. carro bom. ia ficar lindo na minha plataforma', 'guincho: abraço. valdir');

export const SCENES = Object.fromEntries(list.map(s => [s.id, s]));
export const SCENES_BY_TRIGGER = {};
for (const s of list) (SCENES_BY_TRIGGER[s.when] ||= []).push(s);
