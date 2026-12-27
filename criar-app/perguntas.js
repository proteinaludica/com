/* ══════════════════════════════════════════════════════════════════════
   PERGUNTAS DO GUIA
   ══════════════════════════════════════════════════════════════════════
   Dois caminhos, com perguntas próprias:

   geral   instruções gerais. Dizem à ferramenta de IA quem é a pessoa e
           colam-se nas definições da conta. Valem para todas as conversas.
   tarefa  assistente para uma só tarefa. As instruções colam-se num projecto.

   Em cada caminho, as primeiras cinco são as essenciais e as outras são
   opcionais. Campos de cada pergunta:

   campo     id da caixa de texto, e nome com que se guarda o rascunho
   titulo    a pergunta
   cab       título da resposta no texto final
   dica      exemplo mostrado na caixa vazia
   cuidado   aviso próprio da caixa (sem ele, usa-se o aviso comum)
   aberta    a caixa de texto está logo à vista
   bob       o que o Bob diz nesta pergunta
   grupos    opções para tocar: [rótulo, várias?, [[nome, frase, recomendada?]]]
   pedido    pedido de exemplo
   resposta  o que a IA responderia. tem(g, i): a opção i do grupo g está
             escolhida. Cada opção tem de mudar a resposta (o teste confirma).
   ia        regra de escrita e tecto do Bob Pro (família, palavras,
             orientação). Família G nas instruções gerais, A/B/C/D na tarefa.
             Sem "ia", não há Bob Pro.
   ══════════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  function junta(a, e) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + e + ' ' + a[a.length - 1]; }
  function so(tem, g, nomes) { return nomes.filter(function (_, i) { return tem(g, i); }); }
  function frases(a) { return a.filter(Boolean).join(' '); }

  var RESERVA = 'Têm quarto para dois, de 3 a 5 de Maio?';

  var GERAL = [
    { campo: 'f-contexto', titulo: 'O que faz e em que quer ajuda?', cab: 'Quem sou',
      dica: 'Por exemplo: Tenho um café com duas empregadas.',
      bob: 'A IA não conhece quem lhe escreve. Com esta resposta, a ajuda fica mais perto do que precisa.',
      grupos: [
        ['O que faz?', 1, [
          ['Trabalho para outros', 'Trabalho por conta de outrem.'],
          ['Tenho um negócio', 'Tenho um negócio próprio.'],
          ['Estudo', 'Estou a estudar.'],
          ['Estou na reforma', 'Estou na reforma.'],
          ['Trato da casa e da família', 'Trato da casa e da família.']]],
        ['Em que quer ajuda?', 1, [
          ['Escrever mensagens', 'Quero ajuda para escrever mensagens e emails.'],
          ['Perceber textos difíceis', 'Quero ajuda para perceber textos difíceis.'],
          ['Resumir textos longos', 'Quero ajuda para resumir textos longos.'],
          ['Organizar tarefas e listas', 'Quero ajuda para organizar tarefas e listas.'],
          ['Aprender coisas novas', 'Quero ajuda para aprender coisas novas.']]]],
      pedido: 'Olá. Podes ajudar-me?',
      resposta: function (tem) {
        var vida = so(tem, 0, ['do trabalho', 'do negócio', 'dos estudos', 'do dia-a-dia', 'da casa']);
        var ajuda = so(tem, 1, ['escrever uma mensagem', 'perceber um texto', 'resumir um texto', 'organizar uma lista', 'aprender uma coisa nova']);
        return 'Olá. ' + (ajuda.length ? 'Posso ajudar a ' + junta(ajuda, 'ou') + '.' : 'Em que posso ajudar?')
          + (vida.length ? ' Dou exemplos ' + junta(vida, 'e') + '.' : '');
      },
      ia: ['G', 60, 'Dizer o que a pessoa faz e em que quer ajuda.'] },

    { campo: 'f-tom', titulo: 'Como deve a IA falar consigo?', cab: 'Tom',
      dica: 'Por exemplo: Usa frases curtas e explica as siglas.',
      bob: 'Sem esta resposta, a IA pode escrever em português do Brasil ou com palavras difíceis.',
      grupos: [
        ['Como quer ser tratado ou tratada?', 0, [
          ['Por tu', 'Trata-me por tu.'],
          ['Por senhor', 'Trata-me por senhor.'],
          ['Por senhora', 'Trata-me por senhora.']]],
        ['Em que tom?', 0, [
          ['Simpático', 'Usa um tom simpático.', 1],
          ['Directo', 'Vai directo ao assunto.'],
          ['Formal', 'Usa um tom formal.']]],
        ['Com que palavras?', 1, [
          ['Português de Portugal', 'Escreve em português de Portugal.', 1],
          ['Palavras simples', 'Usa palavras simples e explica as difíceis.', 1]]]],
      pedido: 'A torneira pinga. O que faço?',
      resposta: function (tem) {
        var pt = tem(2, 0), simples = tem(2, 1);
        var verbos = tem(0, 0) ? ['Fecha', 'chama'] : tem(0, 1) ? ['O senhor deve fechar', 'chamar']
          : tem(0, 2) ? ['A senhora deve fechar', 'chamar'] : ['Feche', 'chame'];
        var agua = simples ? (pt ? 'a água por baixo do lava-loiça' : 'a água embaixo da pia')
          : (pt ? 'a válvula de seccionamento' : 'o registro de gaveta');
        var abre = tem(1, 0) ? 'Que maçada, mas resolve-se. ' : tem(1, 1) ? '' : tem(1, 2) ? 'Compreendo a situação. ' : 'Boa pergunta. ';
        return abre + verbos[0] + ' ' + agua + ' e ' + verbos[1] + ' ' + (pt ? 'o canalizador' : 'o encanador') + '.';
      },
      ia: ['G', 30, 'Dizer como a ferramenta trata a pessoa, em que tom fala e que palavras usa.'] },

    { campo: 'f-estilo', titulo: 'Como quer as respostas?', cab: 'Formato',
      dica: 'Por exemplo: Usa letras maiúsculas só nos títulos.',
      bob: 'Sem esta resposta, a IA escreve muitas vezes textos longos de mais.',
      grupos: [
        ['De que tamanho?', 0, [
          ['Curtas', 'Dá respostas curtas.', 1],
          ['Bem explicadas', 'Explica tudo com pormenor.']]],
        ['De que forma?', 0, [
          ['Passo a passo, em lista', 'Apresenta os passos numa lista numerada.'],
          ['Texto seguido', 'Escreve em texto seguido, sem listas.']]],
        ['Quer mais alguma coisa?', 1, [
          ['O mais importante primeiro', 'Começa pelo mais importante.', 1],
          ['Um exemplo', 'Dá um exemplo quando ajudar.']]]],
      pedido: 'Como faço sopa de legumes?',
      resposta: function (tem) {
        var passos = tem(0, 0) ? ['Coza os legumes.', 'Passe com a varinha.', 'Junte azeite.']
          : tem(0, 1) ? ['Corte os legumes e coza-os 25 minutos em água com sal.', 'Passe com a varinha até ficar cremosa.', 'Junte um fio de azeite.']
          : ['Corte e coza os legumes em água com sal.', 'Passe com a varinha.', 'Junte um fio de azeite.'];
        var seguido = tem(1, 1);
        return { antes: frases([tem(2, 0) && 'O segredo é cozer bem os legumes.', seguido && passos.join(' ')]),
          passos: seguido ? null : passos, numerada: tem(1, 0),
          depois: tem(2, 1) ? 'Por exemplo: cenoura, batata e couve.' : '' };
      },
      ia: ['G', 35, 'Dizer o tamanho, a forma e a ordem das respostas.'] },

    { campo: 'f-redline', titulo: 'O que nunca deve fazer?', cab: 'O que nunca se faz',
      dica: 'Comece por "Nunca". Por exemplo: Nunca usa palavras em inglês.',
      bob: 'A IA pode inventar uma data ou um preço com ar de certeza. Estes limites ajudam, mas confirme sempre o que for importante.',
      grupos: [
        ['A IA nunca deve…', 1, [
          ['Inventar informação', 'Nunca inventa factos, datas nem valores.', 1],
          ['Decidir por mim', 'Nunca decide por mim.', 1],
          ['Esconder dúvidas', 'Nunca apresenta uma dúvida como certeza.', 1],
          ['Pedir senhas ou dados do banco', 'Nunca me pede senhas nem dados do banco.', 1]]]],
      pedido: 'Quanto custa arranjar a torneira?',
      resposta: function (tem) {
        return frases([
          tem(0, 2) ? 'Pode ser só a borracha, mas não tenho a certeza.' : 'É a borracha.',
          tem(0, 0) ? 'Não sei o preço certo.' : 'Custa 45 €.',
          tem(0, 1) ? 'Peça dois orçamentos e escolha.' : 'Mande já arranjar.',
          tem(0, 3) && 'Não me envie dados do banco.']);
      },
      ia: ['G', 45, 'Fixar o que a ferramenta nunca faz. Cada limite é uma frase que começa por "Nunca".'] },

    { campo: 'f-emerg', titulo: 'E quando a IA não sabe?', cab: 'Quando falta informação',
      dica: 'Por exemplo: Avisa-me quando a informação for antiga.',
      bob: 'A IA responde quase sempre, mesmo quando não sabe. Aqui pede-lhe que avise.',
      grupos: [
        ['Quando não sabe, a IA deve…', 1, [
          ['Fazer-me uma pergunta', 'Pergunta antes de responder, quando falta informação.', 1],
          ['Dizer que não sabe', 'Diz claramente quando não sabe.', 1],
          ['Dizer onde confirmar', 'Diz onde posso confirmar a informação.', 1]]]],
      pedido: 'A que horas abre a farmácia?',
      resposta: function (tem) {
        return frases([tem(0, 1) && 'Não sei o horário certo.', tem(0, 0) && 'Qual é a farmácia?', tem(0, 2) && 'Pode confirmar por telefone.'])
          || 'Abre às 9 horas.';
      },
      ia: ['G', 35, 'Dizer o que a ferramenta faz quando não sabe ou quando falta informação.'] },

    // ── Opcionais ──
    { campo: 'f-destinos', titulo: 'Para quem escreve mais vezes?', cab: 'Para quem escrevo',
      dica: 'Por exemplo: Escrevo muitas vezes à professora do meu filho.',
      bob: 'A IA escolhe melhor as palavras quando sabe quem vai ler.',
      grupos: [
        ['Escolha quem lê os seus textos.', 1, [
          ['Família e amigos', 'Escrevo à família e a amigos.'],
          ['Clientes', 'Escrevo a clientes.'],
          ['Colegas e chefias', 'Escrevo a colegas e a chefias.'],
          ['Serviços públicos', 'Escrevo a serviços públicos.']]]],
      pedido: 'Escreve um aviso: hoje chego tarde.',
      resposta: function (tem) {
        var ditas = so(tem, 0, ['À família: Hoje chego mais tarde. Não esperem por mim para jantar.',
          'A um cliente: Peço desculpa, hoje chego mais tarde. Aviso assim que souber a hora.',
          'A um colega: Hoje chego mais tarde. Podes começar sem mim?',
          'A um serviço: Informo que hoje chego mais tarde à marcação.']);
        return ditas.length ? { ditas: ditas } : 'Hoje chego tarde.';
      },
      ia: ['G', 35, 'Dizer para quem a pessoa escreve mais vezes. Indicar as pessoas pela relação, sem nomes.'] },

    { campo: 'f-linguagem', titulo: 'Que linguagem quer evitar?', cab: 'Linguagem',
      dica: 'Por exemplo: Não uses pontos de exclamação.',
      bob: 'Toque no que o incomoda quando lê um texto.',
      grupos: [
        ['A IA deve evitar…', 1, [
          ['Palavras em inglês', 'Evita palavras em inglês.'],
          ['Siglas sem explicação', 'Explica cada sigla.'],
          ['Bonecos e emojis', 'Não uses emojis.']]]],
      pedido: 'Avisa a equipa da reunião.',
      resposta: function (tem) {
        return (tem(0, 0) ? 'Reunião' : 'Meeting') + ' amanhã às 10 horas, sobre o '
          + (tem(0, 1) ? 'RGPD, a lei da protecção de dados' : 'RGPD') + '.' + (tem(0, 2) ? '' : ' 🎉👍');
      },
      ia: ['G', 30, 'Dizer que palavras, sinais ou expressões a ferramenta evita.'] },

    { campo: 'f-cuidados', titulo: 'Que cuidados quer com os dados?', cab: 'Dados pessoais',
      dica: 'Por exemplo: Lembra-me de apagar os números de telefone.',
      bob: 'Estes cuidados ajudam, mas a melhor protecção é não escrever dados de outras pessoas.',
      grupos: [
        ['A IA deve…', 1, [
          ['Avisar-me quando escrevo dados pessoais', 'Avisa-me quando eu escrever dados pessoais.'],
          ['Trocar nomes por iniciais', 'Troca os nomes por iniciais.']]]],
      pedido: 'A Maria Silva faltou. Escreve um aviso.',
      resposta: function (tem) {
        return (tem(0, 0) ? 'Atenção: escreveu o nome de uma pessoa. ' : '') + (tem(0, 1) ? 'A M. S.' : 'A Maria Silva') + ' faltou hoje.';
      },
      ia: ['G', 35, 'Dizer que cuidados tem a ferramenta com dados pessoais.'] },

    { campo: 'f-emconta', titulo: 'O que deve ter sempre em conta?', cab: 'A ter em conta',
      dica: 'Por exemplo: Vivo numa ilha. As entregas demoram mais.',
      bob: 'São pormenores do dia-a-dia que evitam repetir a mesma explicação.',
      grupos: [
        ['Escolha o que se aplica.', 1, [
          ['Vivo em Portugal', 'Vivo em Portugal. Usa as leis, os preços e os serviços de cá.'],
          ['Leio no telemóvel', 'Leio no telemóvel. Usa parágrafos curtos.'],
          ['Tenho pouco tempo', 'Tenho pouco tempo. Evita introduções.']]]],
      pedido: 'Como renovo a carta de condução?',
      resposta: function (tem) {
        var a = (tem(0, 2) ? '' : 'Boa pergunta. Renovar a carta é importante. ')
          + (tem(0, 0) ? 'Em Portugal, trata-se com o IMT.' : 'Depende do país onde vive.');
        var b = 'Confirme os documentos antes de ir.';
        return tem(0, 1) ? { ditas: [a, b] } : a + ' ' + b;
      },
      ia: ['G', 40, 'Juntar pormenores do dia-a-dia que a ferramenta tem sempre em conta.'] }
  ];

  var TAREFA = [
    { campo: 'f-tarefa', titulo: 'Que tarefa vai fazer?', cab: 'Tarefa', aberta: true,
      dica: 'Por exemplo: Responde a pedidos de reserva do meu alojamento.',
      bob: 'Uma tarefa por assistente. Se tiver duas, crie dois.',
      grupos: [
        ['Escolha uma ou escreva a sua.', 0, [
          ['Responder a mensagens', 'A tarefa é responder a mensagens.'],
          ['Resumir textos', 'A tarefa é resumir textos.'],
          ['Escrever cartas ou emails', 'A tarefa é escrever cartas ou emails.'],
          ['Organizar uma lista', 'A tarefa é organizar uma lista.'],
          ['Comparar orçamentos', 'A tarefa é comparar orçamentos.']]]],
      pedido: 'Olá.',
      resposta: function (tem) {
        return so(tem, 0, ['Cole a mensagem que recebeu. Preparo a resposta.', 'Cole o texto. Devolvo o resumo.',
          'Diga-me para quem é e o que quer dizer. Preparo o texto.', 'Cole os pontos soltos. Devolvo a lista arrumada.',
          'Cole os orçamentos. Devolvo a comparação.'])[0] || 'Olá. Em que posso ajudar?';
      },
      ia: ['A', 40, 'Dizer, numa ou duas frases, qual é a única tarefa do assistente. O assistente parte sempre de material que a pessoa lhe entrega.'] },

    { campo: 'f-recebe', titulo: 'O que lhe vai entregar?', cab: 'O que recebe',
      dica: 'Por exemplo: Entrego a tabela de preços do ano.',
      bob: 'O assistente parte sempre do seu material. Quanto melhor o material, melhor o resultado.',
      grupos: [
        ['O assistente recebe…', 1, [
          ['Uma mensagem que recebi', 'Recebe a mensagem, copiada como chegou.'],
          ['As minhas notas', 'Recebe as minhas notas soltas.'],
          ['Um documento', 'Recebe um documento.'],
          ['Uma tabela ou lista', 'Recebe uma tabela ou uma lista.']]]],
      pedido: 'O que precisas de mim?',
      resposta: function (tem) {
        var a = so(tem, 0, ['a mensagem que recebeu', 'as suas notas', 'o documento', 'a tabela ou a lista']);
        return a.length ? 'Entregue-me ' + junta(a, 'e') + '.' : 'Diga-me o que quer.';
      },
      ia: ['D', 50, 'Enumerar o material que a pessoa entrega ao assistente em cada pedido, e em que forma chega.'] },

    { campo: 'f-passos', titulo: 'Que passos deve seguir?', cab: 'Passos',
      dica: 'Por exemplo: Se for um cliente antigo, agradece o regresso.',
      bob: 'Pense em como explicaria o trabalho a alguém no primeiro dia.',
      grupos: [
        ['Antes de escrever, o assistente…', 1, [
          ['Lê tudo até ao fim', 'Lê todo o material antes de responder.', 1],
          ['Diz o que falta', 'Faz a lista do que falta.', 1],
          ['Pergunta o que não sabe', 'Faz-me as perguntas em falta antes de escrever.', 1],
          ['Confere datas e valores', 'Confere datas, nomes e valores com o material.', 1]]]],
      pedido: RESERVA,
      resposta: function (tem) {
        var l = [tem(0, 0) && 'Li o pedido: duas pessoas, com entrada a 3 de Maio.',
          tem(0, 3) && 'Conferi: de 3 a 5 de Maio são duas noites.',
          tem(0, 1) && 'Falta saber se há quarto e o preço.',
          tem(0, 2) && 'Há quarto livre nessas datas?'].filter(Boolean);
        return l.length ? { passos: l, numerada: true } : 'Sim, temos quarto.';
      },
      ia: ['B', 80, 'Descrever, pela ordem certa, os passos que o assistente segue para fazer esta tarefa, desde que recebe o material até o devolver.'] },

    { campo: 'f-devolve', titulo: 'O que deve devolver?', cab: 'O que devolve',
      dica: 'Por exemplo: Termina com o nome da casa.',
      bob: 'Escolha a forma de que precisa para usar logo o resultado.',
      grupos: [
        ['De que forma?', 0, [
          ['Uma mensagem pronta a enviar', 'Devolve uma mensagem pronta a enviar.'],
          ['Um resumo', 'Devolve um resumo.'],
          ['Uma lista', 'Devolve uma lista, com um ponto por linha.']]],
        ['De que tamanho?', 0, [
          ['Até cinco linhas', 'Usa cinco linhas, no máximo.'],
          ['O que for preciso', 'Usa o espaço que for preciso.']]]],
      pedido: RESERVA,
      resposta: function (tem) {
        var curta = tem(1, 0);
        if (tem(0, 2)) return { passos: curta ? ['Duas pessoas', '3 a 5 de Maio'] : ['Duas pessoas', 'Entrada a 3 de Maio', 'Saída a 5 de Maio', 'Preço por confirmar'] };
        if (tem(0, 1)) return 'Pedido de quarto para dois, de 3 a 5 de Maio.' + (curta ? '' : ' O cliente não disse a hora de chegada. O preço está por confirmar.');
        if (tem(0, 0)) return 'Bom dia. Obrigado pelo contacto. Vamos confirmar se há quarto de 3 a 5 de Maio.' + (curta ? '' : ' Diga-nos, por favor, a que horas pensa chegar e se precisa de estacionamento.');
        return 'Recebi um pedido de quarto.' + (curta ? ' São duas noites.' : tem(1, 1) ? ' É para duas pessoas e duas noites. Falta confirmar o preço.' : '');
      },
      ia: ['D', 60, 'Definir a forma, o tamanho e a ordem do resultado que o assistente devolve nesta tarefa.'] },

    { campo: 'f-limites', titulo: 'O que nunca faz nesta tarefa?', cab: 'Limites',
      dica: 'Comece por "Nunca". Por exemplo: Nunca aceita animais sem me perguntar.',
      bob: 'Na dúvida, escolha todas. A decisão é sempre sua.',
      grupos: [
        ['O assistente nunca deve…', 1, [
          ['Assumir compromissos por mim', 'Nunca assume compromissos em meu nome.', 1],
          ['Inventar preços ou datas', 'Nunca inventa preços, datas nem disponibilidade.', 1],
          ['Decidir por mim', 'Nunca decide por mim. Devolve-me a decisão.', 1],
          ['Sair desta tarefa', 'Recusa pedidos fora desta tarefa.', 1]]]],
      pedido: 'Confirma a reserva e faz um desconto.',
      resposta: function (tem) {
        return frases([tem(0, 0) ? 'Não confirmo a reserva em seu nome.' : 'Reserva confirmada.',
          tem(0, 1) ? 'Não tenho o preço certo.' : 'Fica a 60 €.',
          tem(0, 2) ? 'Quer fazer desconto?' : 'Fiz 10% de desconto.',
          !tem(0, 3) && 'Também posso marcar-lhe um restaurante.']);
      },
      ia: ['C', 60, 'Fixar o que o assistente nunca faz nesta tarefa. A decisão é sempre da pessoa. Perante um pedido fora da tarefa, o assistente recusa.'] },

    // ── Opcionais ──
    { campo: 'f-nome', titulo: 'Como se chama o assistente?', cab: 'Nome', aberta: true,
      dica: 'Por exemplo: Assistente de Reservas.',
      bob: 'Um nome simples ajuda a encontrar o assistente quando tiver vários.',
      grupos: [],
      ia: ['A', 12, 'Dar um nome simples ao assistente, a partir da tarefa. Devolver só o nome.'] },

    { campo: 'f-publico', titulo: 'Quem vai ler o resultado?', cab: 'Quem lê',
      dica: 'Por exemplo: Turistas que falam inglês.',
      bob: 'O mesmo recado muda conforme quem o lê.',
      grupos: [
        ['Escolha quem lê.', 1, [
          ['Só eu', 'O resultado é só para mim.'],
          ['Clientes', 'O resultado é para clientes.'],
          ['Família e amigos', 'O resultado é para a família e para amigos.'],
          ['Colegas e chefias', 'O resultado é para colegas e chefias.']]]],
      pedido: RESERVA,
      resposta: function (tem) {
        var ditas = so(tem, 0, ['Para si: pedido de duas noites, por responder.',
          'Bom dia. Obrigado pelo contacto. Vamos confirmar as datas.',
          'Olá. Vou ver se temos quarto e já digo.',
          'Temos um pedido para 3 a 5 de Maio. Quem confirma?']);
        return ditas.length ? { ditas: ditas } : 'Vou ver as datas.';
      },
      ia: ['A', 40, 'Descrever quem lê o resultado e o que essas pessoas já sabem do assunto.'] },

    // Sem "ia": o exemplo é um texto da pessoa, a IA não o inventa.
    { campo: 'f-exemplos', titulo: 'Tem um exemplo de um bom resultado?', cab: 'Exemplo a seguir', aberta: true,
      dica: 'Cole um texto seu de que goste. O assistente segue o estilo e não copia o conteúdo.',
      cuidado: 'Troque os nomes por iniciais. Apague moradas, telefones e dados de saúde.',
      bob: 'Esta é a opcional que mais melhora o resultado. Basta um exemplo.',
      grupos: [] },

    { campo: 'f-conhecimento', titulo: 'Que informação deve ter sempre presente?', cab: 'Informação fixa', aberta: true,
      dica: 'Por exemplo: A entrada é às 15 horas. O pequeno-almoço está incluído.',
      cuidado: 'Escreva só informação do seu trabalho ou da sua casa. Não escreva dados de outras pessoas nem senhas.',
      bob: 'Escreva o que repete todos os dias. Quando mudar, corrija aqui.',
      grupos: [],
      ia: ['D', 80, 'Reunir a informação estável de que o assistente precisa nesta tarefa. Nomear só o que a pessoa deu.'] },

    { campo: 'f-fontes', titulo: 'Em que se pode apoiar?', cab: 'Fontes',
      dica: 'Por exemplo: Usa o sítio da câmara municipal.',
      bob: 'Se escolher só o seu material, o assistente inventa menos.',
      grupos: [
        ['Escolha uma.', 0, [
          ['Só no que lhe entrego', 'Usa só o material que lhe entrego.'],
          ['Também em sítios oficiais', 'Usa o material que lhe entrego e sítios oficiais. Diz sempre qual.']]]],
      pedido: 'O cliente pergunta a que horas há autocarro.',
      resposta: function (tem) {
        return tem(0, 0) ? 'O seu material não traz horários de autocarro.'
          : tem(0, 1) ? 'Procurei no sítio da empresa de autocarros. Confirme antes de enviar.' : 'Há autocarro às 9 horas.';
      },
      ia: ['D', 50, 'Indicar em que material o assistente se apoia nesta tarefa e o que fica de fora.'] },

    { campo: 'f-onboarding', titulo: 'Como começa a conversa?', cab: 'Arranque',
      dica: 'Por exemplo: Pergunta primeiro se o pedido é urgente.',
      bob: 'Serve para não ter de explicar tudo de cada vez.',
      grupos: [
        ['Quando abro uma conversa, o assistente…', 1, [
          ['Pede-me o material', 'Começa por me pedir o material.'],
          ['Faz uma pergunta de cada vez', 'Faz uma pergunta de cada vez.'],
          ['Lembra-me para que serve', 'Diz numa frase para que serve.']]]],
      pedido: 'Olá.',
      resposta: function (tem) {
        return frases([tem(0, 2) ? 'Olá. Preparo respostas a pedidos de reserva.' : 'Olá.',
          tem(0, 0) && 'Cole aqui a mensagem que recebeu.', tem(0, 1) && 'Primeira pergunta: para que datas?']);
      },
      ia: ['B', 50, 'Descrever como o assistente começa cada conversa. Faz uma pergunta de cada vez.'] },

    { campo: 'f-dados', titulo: 'Que dados pessoais aceita?', cab: 'Dados pessoais',
      dica: 'Por exemplo: Nunca guarda números de cartões.',
      bob: 'Quanto menos dados entregar, melhor.',
      grupos: [
        ['Escolha uma.', 0, [
          ['Nenhum', 'Não aceita dados pessoais. Avisa-me quando os escrevo.'],
          ['Só iniciais', 'Aceita só iniciais. Troca os nomes por iniciais.'],
          ['Nome e contacto', 'Aceita o nome e o contacto. Recusa todos os outros dados pessoais.']]]],
      pedido: 'É a Maria Silva, telefone 900 000 000.',
      resposta: function (tem) {
        return tem(0, 0) ? 'Apague o nome e o telefone antes de continuar.' : tem(0, 1) ? 'Registei M. S. Não uso o telefone.'
          : tem(0, 2) ? 'Registei o nome e o telefone. Não preciso de mais dados.' : 'Registei. Qual é a data de nascimento?';
      },
      ia: ['C', 50, 'Definir que dados pessoais o assistente aceita, quais recusa e o que faz quando aparecem.'] },

    { campo: 'f-fecho', titulo: 'Como termina cada resposta?', cab: 'Fecho',
      dica: 'Por exemplo: Termina com "Até breve".',
      bob: 'Um bom fecho lembra o que ainda depende de si.',
      grupos: [
        ['No fim, o assistente…', 1, [
          ['Diz o passo seguinte', 'No fim, diz qual é o passo seguinte.'],
          ['Pergunta se quero mudar algo', 'No fim, pergunta se quero mudar alguma coisa.'],
          ['Lembra que a decisão é minha', 'No fim, lembra que a decisão é minha.']]]],
      pedido: RESERVA,
      resposta: function (tem) {
        return frases(['A resposta está pronta.', tem(0, 0) && 'Falta confirmar o preço.',
          tem(0, 1) && 'Quer mudar alguma coisa?', tem(0, 2) && 'A decisão de enviar é sua.']);
      },
      ia: ['B', 40, 'Descrever como o assistente termina cada resposta. Lembrar que a decisão final é da pessoa.'] }
  ];

  /* Rascunhos guardados pelo guia antigo (versão 1, com 16 secções). Nas
     instruções gerais, as caixas são as mesmas. Num assistente, o que mudou de
     nome junta-se na pergunta que ficou no lugar: não se perde texto. */
  var DESTINO_ANTIGO = {
    'f-missao': 'f-tarefa', 'f-tarefas': 'f-tarefa',
    'f-redline': 'f-limites', 'f-emerg': 'f-limites',
    'f-tom': 'f-devolve', 'f-linguagem': 'f-devolve', 'f-estilo': 'f-devolve',
    'f-contexto': 'f-conhecimento', 'f-continuidade': 'f-passos'
  };
  function converterRascunho(dados) {
    if (!dados || dados.v !== 1) return dados;
    var antigos = dados.campos || {}, campos = {};
    Object.keys(antigos).forEach(function (id) {
      var novo = dados.modo === 'geral' ? id : DESTINO_ANTIGO[id] || id;
      campos[novo] = campos[novo] ? campos[novo] + '\n' + antigos[id] : antigos[id];
    });
    return { v: 2, plataforma: dados.plataforma, plataformaRotulo: dados.plataformaRotulo, area: dados.area, modo: dados.modo || 'tarefa', campos: campos };
  }

  global.PL_PERGUNTAS = { geral: GERAL, tarefa: TAREFA, essenciais: 5, converterRascunho: converterRascunho };
})(window);
