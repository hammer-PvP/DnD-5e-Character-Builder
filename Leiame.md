# Character Builder 1.0.2

**[Read this guide in English](README.md)**

O **Character Builder** guia a criação de personagens de D&D 5e, a Subida de Nível, a multiclasse e os descansos no Foundry Virtual Tabletop 14. O Mestre escolhe os livros e as regras da campanha, e os jogadores fazem suas escolhas em telas que mostram só o que os personagens deles podem ter.

<p align="center">
  <img src="assets/tutorial/start-character.png" alt="Botão dourado do Character Builder em uma ficha nova" width="780">
</p>

Este guia tem três partes: [o que saber antes de começar](#antes-de-começar), [o guia do Mestre](#para-o-mestre) e [o guia dos jogadores](#para-os-jogadores). Uma [referência](#referência) fecha o texto, e o [manual completo](docs/Character-Builder-Manual.md), em inglês, descreve cada configuração.

Os nomes dos botões e das configurações do Character Builder aparecem aqui como na versão em português do módulo. Os menus do próprio Foundry aparecem em inglês.

## Antes de Começar

### Como funciona

- **Os livros trazem as regras.** O Character Builder lê as classes, espécies, talentos e magias do conteúdo que você tem no Foundry e mostra as escolhas em telas próprias. Ele não contém texto de nenhum livro.
- **O D&D5e aplica as regras.** Cada resposta passa pelo sistema nativo de Advancement do D&D5e, então a ficha pronta é um personagem normal do D&D5e.
- **As escolhas são feitas em um rascunho.** O personagem real só muda no final, com **Finalizar Personagem** ou **Aplicar Subida de Nível**. Se algo falhar, a ficha volta a ser como era.
- **O Mestre decide, o jogador escolhe.** O Mestre concede níveis e descansos e define as regras da campanha. O jogador completa tudo na própria ficha.
- **O D&D5e joga o personagem.** Ataques, dano, espaços de magia e recuperação ficam com o sistema D&D5e. O Character Builder acrescenta uma [assistência de regras](#assistência-de-regras) opcional.

### Do que você precisa

- Foundry VTT 14.367 ou mais novo, dentro da versão 14.
- O sistema D&D5e, da versão 6.0.0 à 6.1.999.
- [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) 1.13.5.1 ou mais novo.
- **Conteúdo oficial para os personagens.** O módulo **Player's Handbook (2024)** é a base recomendada. Sem ele, o SRD 5.2 gratuito, que vem no sistema D&D5e, traz um conjunto menor de classes, espécies, talentos e magias.

Outros módulos de conteúdo funcionam junto com o Player's Handbook, como o **World of Warcraft**, cujas variantes de classe aparecem dentro da classe em que se baseiam. O Character Builder lê a estrutura do conteúdo, então um módulo que usa os dados nativos do D&D5e não precisa de suporte especial. O SRD 5.1 e o conteúdo compatível de 2014 usam as regras de progressão de 2014.

### Idioma

O Character Builder está disponível em **inglês** e em **português do Brasil**. Ele usa o idioma que cada pessoa escolheu no Foundry, em **Game Settings > Configure Settings > Core > Language Preference**. Um Mestre em português e um jogador em inglês podem jogar na mesma mesa.

Os nomes de classes, características, magias e itens vêm dos livros e ficam como estão lá. Os nomes de perícias, condições e idiomas vêm do sistema D&D5e, que só existe em inglês, e mudam com um módulo que traduza o sistema.

## Para o Mestre

### Instalação

1. Faça uma cópia de segurança do mundo. Na tela de Setup do Foundry, abra **Add-on Modules → Install Module**.
2. Cole o endereço abaixo em **Manifest URL** e clique em **Install**.

   `https://github.com/hammer-PvP/DnD-5e-Character-Builder/releases/latest/download/module.json`

3. Instale o libWrapper se o Foundry pedir. Abra seu mundo e ative o **libWrapper** e o **Character Builder (DnD 5e)** em **Manage Modules**.
4. Confira a versão em Manage Modules e depois configure as fontes de conteúdo e as regras da campanha.

Para instalar à mão, feche o Foundry e extraia o `dnd5e-character-builder.zip` em `Data/modules/dnd5e-character-builder/`. Confira se `module.json`, `scripts/`, `templates/` e `styles/` estão direto nessa pasta. Guarde a instalação anterior fora da pasta de módulos. Para voltar atrás, restaure essa pasta e a cópia de segurança do mundo que combina com ela.

#### O libWrapper é obrigatório

O Character Builder exige o **libWrapper 1.13.5.1 ou mais novo**. A dependência está declarada no `module.json` com o endereço oficial, e o Foundry pode encontrá-la e instalá-la junto com o Character Builder. O Foundry não consegue ativar o Character Builder enquanto ela estiver ausente ou desativada.

O libWrapper coordena com outros pacotes as funções do D&D5e que o módulo precisa envolver e avisa o Mestre quando há conflito. O Character Builder não substitui diretamente os métodos do Foundry nem do D&D5e.

### Prepare a campanha

1. Abra **Game Settings → Configure Settings → Character Builder → Configurações do Character Builder**.
2. Em **Configurar Fontes de Conteúdo**, ative os livros e pacotes da campanha. Só o conteúdo deles aparece para os jogadores. Veja [Fontes de Conteúdo](#fontes-de-conteúdo).
3. Escolha as regras: modelo de progressão, métodos dos Valores de Atributo, Pontos de Vida, multiclasse, talentos e a Loja de Equipamento Inicial.
4. Escolha como os personagens avançam. No **Marco**, você concede cada nível. Na **Subida de Nível Livre**, os donos avançam direto pela ficha.
5. Se quiser, ative a **Disponibilidade de Descanso Controlada pelo Mestre** e as regras de comida e água. Veja [Character Keeper 2.0](#character-keeper-20--guia-do-mestre).

### Conduza a campanha

1. Crie uma ficha de personagem para cada jogador e torne o jogador dono dela. O botão dourado do **Character Builder** aparece na ficha vazia, no lugar onde depois aparece a seta da Subida de Nível. Os botões também aparecem na ficha de personagem do Tidy 5e Sheets.
2. Quando o grupo avançar, abra a **Ferramenta do Character Builder** e conceda o nível a um personagem ou ao grupo. Se o mundo usa fichas de Grupo nativas do D&D5e, defina um **Grupo Padrão** e use o **Grupo de Trabalho** para uma seleção temporária.
3. Conceda os descansos na mesma ferramenta quando você os controla, ou individualmente nos controles do Mestre na ficha.
4. Mantenha um Mestre conectado enquanto os jogadores criam ou evoluem personagens. É o navegador do Mestre ativo que cria e apaga os rascunhos protegidos, então os jogadores não precisam de permissão para criar fichas.

<p align="center">
  <img src="assets/tutorial/grant-level-ups.png" alt="Ferramenta do Character Builder e controles para conceder nível" width="780">
</p>

### Oriente seus jogadores

- O menu à esquerda mostra as etapas, e um único botão, **Continuar para**, abre a próxima. Uma etapa concluída pode ser aberta de novo.
- As escolhas aparecem na hora e **Continuar** as salva. Fechar a janela salva o que está marcado e mantém o rascunho, e o jogador continua do mesmo ponto depois.
- Se a conexão cair, a etapa volta ao último ponto confirmado. Os resultados rolados ficam.
- Uma opção que o personagem não pode ter continua visível com um cadeado e um motivo curto, como **Já preparada**. Passe o mouse sobre ela para ler o motivo completo no alto de **Detalhes**.
- Um Dado de Vida rolado fica travado, mesmo que o jogador reinicie a Subida de Nível. Só o Mestre pode liberá-lo.
- Quando um livro não aparece, confira as fontes de conteúdo, o acesso do jogador ao pacote e o modelo de progressão.

### Modelo de Progressão das Regras

O Mestre escolhe um modelo de progressão para o mundo:

- **D&D Atual (2024 / SRD 5.2):** a subclasse só pode ser escolhida a partir do nível 3 da classe. Quando um documento de Classe mais antigo pede a subclasse no nível 1 ou 2, o Character Builder leva essa escolha nativa para o nível 3. O D&D5e entrega então, de uma vez, a subclasse e todos os avanços dela até o nível 3.
- **D&D 5ª Edição (2014 / SRD 5.1):** preserva os níveis que os documentos de Classe e Subclasse declaram, incluindo subclasses escolhidas antes do nível 3.

O Character Builder muda só o calendário de avanços que o modelo escolhido exige. A seleção e as concessões continuam com o AdvancementManager nativo do D&D5e.

### Modos de Subida de Nível

Com a **Subida de Nível Livre**, os donos elegíveis começam um avanço direto pela ficha. Ao gravar, o XP vai para o valor do novo nível total do personagem, contando os níveis de multiclasse. O Marco continua sendo o padrão.

Quando o mundo usa **Marco**, a concessão do Mestre também leva o XP da ficha, no mínimo, até o valor do D&D5e para o nível concedido. Um XP maior é preservado. Isso não muda a progressão por XP; só deixa os personagens prontos para uma troca futura.

### Regras de Talento e Atributo +2

O módulo separa três casos:

- **Talento:** todos os talentos, menos a opção genérica de dois pontos de Aumento de Valor de Atributo. Inclui os que dão +1 em um atributo;
- **Atributo +2:** só a opção genérica de Aumento de Valor de Atributo que dá dois pontos;
- **Dádiva Épica:** tem a própria configuração. O Mestre pode dispensar o nível de um presente em **Só para Personagens Elegíveis**.

O Character Builder confere a escolha feita no rascunho com as configurações de talento do Mestre. A prioridade das fontes vale para os seletores de avanço suportados. Navegadores de compêndio abertos à parte continuam como sempre.

### Fontes de Conteúdo

O Character Builder lê os compêndios ativados, em vez de refazer ou copiar os catálogos deles.

1. Abra **Configurações do Character Builder → Configurar Fontes de Conteúdo** para abrir a configuração nativa de fontes do D&D5e. Ative os compêndios de itens e de fichas que a campanha usa. Essas escolhas também valem para o navegador nativo do sistema, fora do Character Builder.
2. Abra **Prioridade das Fontes** e arraste as fontes ativadas (livros e pacotes) para a ordem desejada, da maior prioridade para a menor. No teclado, use Shift + seta para cima ou para baixo. Salve a ordem; esta janela não ativa nem desativa conteúdo.
3. Quando dois documentos elegíveis têm o mesmo tipo e o mesmo identificador preenchido, vale o da fonte com maior prioridade. Só o nome igual não basta. Uma lista fechada de avanço ainda define os documentos permitidos. Nomes oficiais equivalentes de subclasses antigas e atuais são comparados só na navegação; o documento escolhido e seu identificador não mudam.

A **Loja de Equipamento Inicial** usa uma ordem fixa de livros para o inventário dela. A ativação nativa e o acesso do jogador continuam valendo. Veja [Comprar equipamento inicial extra](#comprar-equipamento-inicial-extra).

Todos os compêndios ativados de uma fonte ocupam a mesma posição. Um pacote desativado continua desativado mesmo que outros da mesma fonte estejam ativos. Use os **Filtros de talento** para limitar uma escolha a um compêndio. Fontes desativadas por um tempo guardam a posição salva, e fontes novas entram no fim. O catálogo é atualizado quando a próxima janela do Builder, da Subida de Nível ou do Keeper é carregada; se você mudar as fontes no meio do caminho, reabra a escolha que estava aberta. Não é preciso recarregar o mundo.

Uma concessão obrigatória pode buscar o documento exato que ela declara mesmo quando o compêndio dele está desativado para navegação. Uma escolha opcional desativada é recusada, em vez de ser trocada em silêncio por outro documento. Isso preserva os registros nativos de avanço. Personagens já gravados não são reescritos.

Exemplos de fontes: Player's Handbook, Dungeon Master's Guide, pacotes SRD, módulos de classe e subclasse de terceiros e compêndios do mundo. Documentos importados ou feitos à mão precisam usar dados nativos compatíveis do D&D5e e referências válidas. O nome do livro na etiqueta não prova que o documento vem de um módulo oficial.

Para o Wild Shape, ative uma fonte com fichas de Feras elegíveis, não só a classe e suas características. Um pacote só de fichas pode ser ativado sozinho. O seletor resolve formas equivalentes pela prioridade das fontes, mostra o nome do livro e ordena por ND e nome. ND fracionado aparece como 1/8, 1/4 e 1/2. O SRD não é necessário se houver criaturas elegíveis em outro compêndio ativado. O Circle Forms nativo usa a própria atividade, com ND maior, e divide os usos do Wild Shape. Se o Wild Shape comum só oferecer o limite básico de ND, use direto a atividade Circle Forms. O redirecionamento automático sem o DAS pode depender de como a atividade foi aberta. Com o DAS ativo, use Circle Forms direto; o Character Builder não redireciona a execução do DAS. Se aparecerem poucas formas, confira tipo de criatura, ND, deslocamento, tamanho e fontes.

O Character Builder compara os identificadores dos truques com as aquisições confirmadas, incluindo os registros nativos de escolha, e impede escolhas repetidas na progressão da mesma classe. As progressões de classes diferentes continuam separadas. Concessões incondicionais continuam protegidas, e uma escolha anterior só sai por uma troca que a regra permita. Se as fontes se contradizem ou falta uma referência, reabra a escolha ou corrija a fonte, em vez de inventar uma regra.

Quando uma subclasse dá conjuração a uma classe que não conjura, o CB pode conciliar a escolha nativa de truques da característica Spellcasting concedida com o valor de truques da subclasse. A ligação, o nível de aquisição, a quantidade, a lista de magias e o atributo precisam combinar. Escolhas restritas ou ambíguas não são suprimidas automaticamente. Preserve todas as concessões independentes. Se a fonte estiver incompleta ou em conflito, revise os avanços nativos originais antes de mudá-los. O CB não edita os compêndios de origem nem remove truques em excesso de um personagem existente.

A descrição completa de cada configuração, com padrão, alcance, dependências e efeito na ficha, está no [manual completo](docs/Character-Builder-Manual.md#settings-reference), em inglês.

O Mestre também pode configurar:

- regras de progressão do D&D Atual ou do D&D 5ª Edição (2014);
- métodos dos Valores de Atributo;
- modo de Subida de Nível;
- regras de multiclasse;
- permissões de Talento, Atributo +2 e Dádiva Épica;
- ouro extra da Loja de Equipamento Inicial;
- métodos de avanço de Pontos de Vida;
- regras de cópia de magias do Wizard;
- Descansos Curtos e Longos controlados pelo Mestre;
- metade da recuperação de Descanso Longo no Descanso Curto e a espera dela;
- assistência opcional nos dados;
- exibição do tutorial.

#### Correções e Migrações (Mestre ativo)

Use esta ferramenta para revisar origens de efeitos, níveis das Invocações do Warlock, vínculos de truques e invocações de criaturas do Warcraft, incluindo a montaria Undead do Death Knight. Uma Invocação ausente é marcada para revisão. Veja o histórico de aquisição antes de decidir como restaurá-la. A verificação nunca recria uma escolha incerta.

1. Faça uma cópia de segurança do mundo e feche os fluxos de personagem abertos. Como Mestre ativo, abra **Game Settings → Configure Settings → Character Builder → Correções e Migrações**.
2. Clique em **Verificar Personagens**. As fichas são lidas sem mudança nenhuma. Rascunhos, cópias de segurança e gravações protegidas ficam de fora. Casos de origem incerta aparecem só para revisão.
3. Marque as correções desejadas. Use **Selecionar Tudo** ou **Limpar Seleção** se precisar. Clique em **Executar Correções Selecionadas**, confira a quantidade e confirme. O módulo confere os dados de novo e mostra o resultado de cada personagem.
4. Olhe o resultado na ficha. Em um Warlock, confira o truque escolhido e o efeito do companheiro em Find Familiar. Em um Death Knight, abra Find Steed e veja as opções de conjuração.
5. Para desfazer, selecione o personagem em **Última correção por personagem** e clique em **Desfazer Última Correção**. Cada execução substitui o ponto de recuperação anterior daquele personagem. Desfazer restaura só os itens afetados e é bloqueado se eles mudaram depois. Guarde a cópia do mundo para mudanças mais antigas.

As correções só acontecem quando o Mestre confirma. Os compêndios de origem não são tocados. Use **Revisar Dados de Personagem** para marcas esquecidas de rascunho ou de segurança.

#### Normalizador de Dados de Personagem (Mestre)

Use **Game Settings → Character Builder → Revisar Dados de Personagem** quando um personagem restaurado é tratado por engano como cópia de segurança, quando falta a referência de um rascunho ou quando uma sessão pendente do Keeper aponta para uma autorização vencida.

1. Faça uma cópia de segurança do mundo e feche as janelas do Character Builder, da Subida de Nível e do Keeper. Confira se nenhum jogador está gravando.
2. Abra **Revisar Dados de Personagem** como Mestre ativo. Leia o relatório e marque só as linhas corrigíveis que quer limpar. As linhas só de revisão ficam desativadas.
3. Selecione **Revisar Correções Selecionadas** e confirme. Cada marca é conferida de novo no mundo antes da remoção. Registros alterados ou protegidos são pulados; o resultado e o console mostram o que aconteceu.
4. Reabra a ficha afetada e teste o que não funcionava. Um personagem restaurado que apontava para si mesmo como cópia de segurança pode voltar a descansar depois da limpeza.

A ferramenta só limpa marcas específicas e verificadas do Character Builder: uma marca de segurança desprotegida que aponta para a própria ficha, uma ligação de rascunho ausente ou circular, ou uma sessão vazia e não executada de uma autorização vencida. Ela nunca apaga fichas, itens, talentos, magias, progressão, inventário nem marcas de outro módulo. Cópias sem a ficha de origem, registros de recuperação arquivados, travas de gravação e sessões com execução aplicada ou pendente continuam protegidos ou só para revisão. Para gravações não resolvidas, use as ferramentas de recuperação.

#### Restaurar os Padrões da Versão Atual

As Configurações do Character Builder têm a ação **Restaurar os Padrões da Versão Atual**, só para o Mestre. Ela troca a configuração do módulo no mundo pelos padrões da versão instalada e atualiza a prioridade das fontes, sem mudar a configuração nativa de fontes do D&D5e.

Ela nunca apaga nem muda fichas, itens, níveis, registros de progresso, gravações, rascunhos, cenas ou dados da campanha. Uma janela protegida pede que o Mestre digite `RESET`. A opção **Reiniciar também as preferências individuais dos usuários** limpa as preferências de tutorial de cada usuário; mostrar o tutorial a todos é uma ação separada.

<p align="center">
  <img src="assets/tutorial/content-sources.png" alt="Configuração das fontes de conteúdo do Character Builder" width="780">
</p>

### Character Keeper 2.0 — Guia do Mestre

#### Configure o mundo

1. Em **Game Settings → Configure Settings → D&D5e → Calendar Configuration**, ative o calendário nativo e escolha um calendário válido. Recarregue o mundo se for pedido. O Character Builder não muda essas configurações sozinho.
2. Nas **Configurações do Character Builder**, ative a **Disponibilidade de Descanso Controlada pelo Mestre**. Defina a duração do Descanso Curto (60 minutos por padrão), a do Descanso Longo (8 horas) e o Início do Dia (6h).
3. Desative o Rest Recovery 5e antes de usar os descansos gerenciados. O adaptador antigo continua disponível só para descansos sem controle do Mestre.
4. Se quiser, ative o gerenciamento de Alimentação, de Hidratação ou os dois. Ambos vêm desativados. A Alimentação começa com quatro dias de tolerância e um nível de Exaustão por dia de privação depois disso; a Hidratação começa com zero dias de tolerância e um nível por dia.

#### Conceda e conclua descansos

- Abra a **Ferramenta do Character Builder** e clique em Conceder Descanso Curto ou Conceder Descanso Longo para abrir a janela de cada um. O Descanso Global vale para todos os personagens de jogador concluídos e elegíveis, incluindo os de donos desconectados e os sem usuário, sem depender do Grupo de Trabalho nem da seleção. É preciso um calendário nativo ativo, mesmo em Não Avançar o Tempo do Mundo.
- Descanso Curto: avance a duração configurada ou deixe o Tempo do Mundo como está. Descanso Longo: avance a duração configurada, avance até o próximo início do dia que respeite a duração mínima, ou deixe o tempo como está. Comida Fornecida e Bebida Fornecida atendem à necessidade correspondente naquele descanso.
- O Mestre ativo concede o descanso e o Tempo do Mundo avança uma vez. Os jogadores ou o Mestre concluem o descanso nas fichas, e o descanso nativo acontece sem avançar o tempo de novo. O CB não restringe o descanso de NPCs. A recuperação diária ligada ao calendário continua nativa; quando ela é manual, um descanso global que cruza a virada do dia pede a recuperação diária nativa de cada ficha.
- Para um descanso individual administrativo, use **Conceder Descanso Curto** ou **Conceder Descanso Longo** nos controles do Mestre no topo da ficha. Ele não avança o tempo, não exige suprimentos e não precisa de calendário. As concessões não usadas podem ser revogadas ali. Uma sessão pendente do Keeper precisa ser resolvida antes de uma concessão individual.
- Um novo descanso global substitui as concessões não usadas e as escolhas não executadas do Keeper de cada personagem elegível, mesmo sem jogador ativo. Só o novo descanso fica disponível; os antigos não se acumulam. Quem estiver com uma janela vencida do Keeper deve fechá-la e reabrir o novo descanso. Recuperações, consumo de inventário e escolhas já aplicadas não são desfeitos.
- Um personagem com descanso ou gravação em andamento, ou bloqueado por segurança, mantém a autorização e o registro e fica fora do novo descanso global. O Mestre recebe um aviso com os nomes, e o resto do grupo não é bloqueado. Inspecione e resolva a sessão protegida antes de conceder outro descanso a esse personagem.
- Se o calendário for desativado ou trocado, as concessões globais pendentes ficam guardadas até o calendário original voltar. Para um descanso global incompleto, use **Retomar Descanso Global Incompleto**. Uma mudança de relógio incerta não é repetida sozinha; confira o horário planejado antes de tentar de novo. Não volte o relógio para forçar uma nova tentativa.

#### Comida, bebida e Exaustão

Clique no ícone de talheres nos botões da ficha para abrir o **Estado de Sobrevivência** a qualquer momento. Verde é saudável, amarelo é em risco e vermelho é privação além da tolerância. Os donos veem o estado; o Mestre ativo pode clicar em Ajustar Estado de Sobrevivência, corrigir dias e níveis e salvar. Zerar Contadores de Privação não mexe na Exaustão; Zerar Todas as Penalidades de Sobrevivência remove só os níveis causados pela sobrevivência. O total previsto preserva as outras fontes de Exaustão. Os ajustes não avançam o tempo nem fazem um descanso. O botão some nas fichas excluídas e quando os dois sistemas estão desativados.

Em um Descanso Longo global, abra **Comida e Bebida** na lista de ações à esquerda e clique em **Selecionar Comida e Bebida**. O explorador lista os consumíveis de comida, tem busca e filtros, mostra as porções e deixa escolher várias por item. Confirmar Seleção volta a um resumo sem consumir nada. Dá para escolher mais suprimentos mesmo com as necessidades atendidas. Comida sem classificação aparece, mas não atende a nada; itens indisponíveis ou sem suporte mostram o motivo. As propriedades nativas `nutritious` e `hydrating` definem o que cada item atende, com regras próprias para rações e água fresca. Suprimentos fornecidos pelo Mestre não exigem item no inventário. **Exigir Porções Separadas de Comida e Bebida** vem desativado, e uma porção que serve de comida e bebida atende às duas necessidades. Ativado, são precisas duas porções, que podem ser da mesma pilha. Só contam as necessidades ativadas.

Se uma necessidade ativada não for atendida, Continuar Descanso Longo abre uma confirmação. Escolha **Continuar Sem Suprimentos** para seguir ou Revisar Suprimentos para mudar a seleção. O descanso nativo e as mudanças do Keeper acontecem primeiro; depois cada porção confirmada é consumida uma vez. Atividades simples de uso próprio, Utility e Heal, usam o consumo nativo do item, e pilhas comuns sem efeito também funcionam. A atividade precisa consumir exatamente um uso do próprio item, sem outro custo. Por exemplo, as Magical Berries de Goodberry podem ser usadas. Atividades ambíguas, vinculadas ou interativas ficam para uso manual, com o motivo no explorador. A cura e os efeitos nativos usam as rolagens e a aplicação do sistema. Os consumíveis do Item Creator são executados pelo próprio Item Creator. Acúmulo, duração e fim do efeito ficam com quem o criou. Os benefícios começam no horário real de uso, depois do descanso.

O registro de sobrevivência conta dias do calendário, não descansos. Um segundo descanso no mesmo dia não soma outra penalidade. Dias pulados entre descansos registrados contam provisoriamente como privação; o primeiro descanso registrado inicia a contagem. Atender à necessidade zera os dias seguidos, não a Exaustão acumulada. Em um Descanso Longo com sobrevivência, o CB desliga a recuperação automática nativa e aplica no máximo um nível de recuperação elegível antes de calcular novas penalidades. Os efeitos nativos de desnutrição e desidratação também bloqueiam a recuperação por conta própria; o CB não os adiciona nem remove. Se a Exaustão total for reduzida por fora, os níveis registrados são ajustados primeiro na alimentação e depois na hidratação.

Um consumo interrompido ou um descanso nativo de resultado incerto fica bloqueado por segurança, em vez de ser repetido. O Mestre precisa inspecionar a ficha, os itens e os efeitos, e a cópia de segurança se for o caso. Feche o Character Keeper em Fechar ou no X e reabra o mesmo descanso. Depois de inspecionar, o Mestre ativo pode escolher Confirmar Descanso Nativo Concluído (e então Aplicar Mudanças Pendentes) ou Resolver Sem Repetir, que consome a concessão e fecha a sessão sem aplicar mais nada. Neste caso, acerte à mão o que ficou pela metade. Nunca confirme um descanso nativo que não terminou.

#### Uso opcional com o DAS

O DAS não é obrigatório. O Character Builder entrega a ele as regras correspondentes quando a automação do DAS está funcionando, conforme o nível de automação e as configurações. Nenhuma versão específica é exigida. A **Assistência de Automação de Regras** mostra as regras entregues desmarcadas e bloqueadas, com o aviso Controlado pelo DAS, sem mudar suas preferências no CB. Com o DAS ausente, desativado ou pausado, o CB usa as preferências salvas. O nível Full entrega Mage Armor, Hunter's Mark, o retorno do Wild Shape e o ciclo das invocações. Há exceções para atividades de poções e para a limpeza de transformações que não são Wild Shape. Teste seu conteúdo, o nível de automação e as configurações antes de usar na campanha.

**Configure os dois módulos:** ative o DAS se quiser, escolha o nível de automação e abra Configurações do Character Builder → Assistência de Automação de Regras → Configurar Regras de Assistência para ver o que está marcado como Controlado pelo DAS. O CB não muda as configurações do DAS.

**Maestria em Arma:** escolha e troque maestrias na criação, na Subida de Nível e no Character Keeper. O DAS Full executa os efeitos em combate. Desative **Combat → Weapons → Weapon Mastery: number and changes** no DAS quando o aviso de compatibilidade aparecer. A etiqueta do DAS na ficha ainda pode abrir um editor de maestria; não o use para mudar escolhas feitas no CB.

**Wild Shape:** escolha e troque as formas conhecidas pelo CB. A quantidade vem dos valores da fonte. As formas elegíveis seguem os perfis de transformação e o ND da subclasse; atividades ligadas a ela, como Circle Forms, podem ampliar as formas permitidas sem aumentar a quantidade. No nível 3 de Druid, um personagem do Circle of the Moon pode aprender uma forma de ND maior na troca normal do Descanso Longo, mas não recebe formas extras só pela subclasse. No nível 4, as duas formas novas podem usar o limite ampliado. Use a atividade de transformação certa (Circle Forms para as ampliadas do PHB) para manter restrições e efeitos. O CB copia as formas gravadas para `flags.dnd5e-combat.forms` na ficha original, para o DAS Full. Use o DAS para transformar e voltar, mas não use Add Form nem outros controles de formas do DAS em personagens mantidos pelo CB.

**Invocações:** no DAS Full, o DAS cuida de criação, donos, permissões, pastas, substituição e limpeza, incluindo Primal Companion e Find Steed. O CB mantém a proteção de nível dos perfis e o acerto de PV só das invocações novas. As existentes não são curadas. A propagação de cura de Beacon of Light fica no CB. Polymorph e outras limpezas que não são Wild Shape são separadas.

**Regras entregues:** o nível Full inclui Great Weapon Fighting, Thrown Weapon Fighting, Potent Spellcasting de Cleric e Druid, Empowered Evocation, Bardic Inspiration, Cutting Words, Mage Armor, Lay on Hands: Remove Poison, Hex, Hunter's Mark, assistência de Maestria em Arma em combate, munição e as invocações e transformações acima. Concentração, efeitos dependentes, poções de cura máxima compatíveis e Blade Ward seguem a cobertura e as configurações. Hex e Hunter's Mark têm controles próprios. O vínculo dos truques de Warlock, os Golpes de Raspão, os Testes Ocultos de Perícia e Ferramenta e a Metade da Recuperação de Descanso Longo no Descanso Curto continuam com o CB. Para as outras regras, veja o aviso Controlado pelo DAS na janela da assistência.

### Opções de Descanso e de Ficha

#### Filtro por Grupo de Aventureiros

A **Ferramenta do Character Builder** usa as fichas de **Grupo** nativas do D&D5e, sem manter outra lista. Quando há Grupos, a Ferramenta mostra o seletor **Grupo de Aventureiros**, com **Todos os Personagens** e uma entrada para cada Grupo. Escolher um Grupo limita as ações em lote aos personagens dele; NPCs e veículos são ignorados.

O filtro vale para conceder níveis, distribuir XP e conceder Dádivas Épicas; os descansos globais o ignoram. **Abrir Grupo de Trabalho** abre a ficha nativa do Grupo, onde o Mestre adiciona ou remove membros. O Character Builder não exige nem muda a opção Primary Party do D&D5e. Sem Grupos no mundo, a Ferramenta lista todos os personagens que não são rascunhos.

#### Descansos controlados pelo Mestre

Veja [Character Keeper 2.0](#character-keeper-20--guia-do-mestre) para descansos globais e individuais, calendário e sobrevivência.

#### Integridade da Ficha dos Personagens de Jogador

O Mestre pode ativar a **Integridade da Ficha dos Personagens de Jogador** para proteger as fichas sem impor as mesmas restrições a toda mesa. Ela vem desativada. Em **Configurar Regras de Integridade**, o Mestre liga e desliga seis grupos de proteção: **Dados e Proficiências do Personagem**, **Inventário e Edição de Itens**, **Conteúdo e Progressão do Personagem**, **Recursos e Espaços de Magia**, **Dinheiro** e **Limite de Magias Preparadas**. Desligar a opção principal pausa tudo sem apagar as escolhas.

A regra **Permitir Conjurar Magias Não Preparadas** aparece nas configurações e em Configurar Regras de Integridade. Ela controla só a conjuração, não a edição da lista preparada:

- **Ativado:** magias comuns de 1º círculo ou superior não preparadas podem ser conjuradas normalmente.
- **Só Fora de Combate:** elas podem ser conjuradas fora de combate, mas um combate iniciado exige a magia preparada.
- **Desativado:** elas não podem ser conjuradas dentro nem fora de combate.

Essa regra exige a opção principal da Integridade da Ficha. A edição da preparação é controlada à parte por **Gerenciar a Preparação de Magias do Descanso Longo com o Character Keeper**. Assim, o Mestre pode devolver a preparação manual na ficha e ainda escolher qualquer regra de conjuração.

A conferência acontece antes de o D&D5e abrir a janela de uso e antes de consumir espaços ou recursos. Por isso, os controles da ficha, a barra de atalhos e as macros seguem a mesma regra. Com **Desativado**, o **Ritual Adept** do Wizard mantém a exceção da regra fora de combate: uma magia ritual não preparada do próprio grimório pode ser conjurada como Ritual, sem espaço e sem círculo superior. A exceção nunca vale em combate, e uma magia que só tem o método de conjuração `ritual` não escapa da regra.

O **Limite de Magias Preparadas** é uma regra numérica separada. Ao ser ativado, as magias comuns em excesso são despreparadas a partir do círculo mais alto; em caso de empate, sai primeiro a que está mais embaixo na lista. Magias Sempre Preparadas e concedidas por características não contam. Preparar além do limite é recusado até outra magia comum ser despreparada.

Com as proteções, os jogadores ainda podem usar e conjurar o que é permitido, equipar, sintonizar, favoritar, ler descrições, encerrar a própria concentração pelo controle nativo e reordenar itens e magias da própria ficha. O consumo nativo, a recuperação em descansos, a conversão e transferência de dinheiro e as transferências do Item Piles continuam disponíveis. As ações do Mestre e as gravações autorizadas do Character Builder ficam fora da proteção.

#### Rest Recovery 5e

O adaptador antigo só tem suporte com a Disponibilidade de Descanso Controlada pelo Mestre desativada. Desative o Rest Recovery antes de usar os descansos gerenciados; o descanso nativo do D&D5e cuida da recuperação.

#### Metade da Recuperação de Descanso Longo no Descanso Curto

O Mestre pode ativar esta regra homebrew opcional. Ela vem desativada, então instalar ou atualizar o Character Builder não muda as regras de descanso de nenhuma campanha.

Depois de um Descanso Curto nativo, ela recupera metade do máximo, arredondada para baixo, de cada reserva que só volta no Descanso Longo, até o que foi gasto. Podem entrar espaços de magia normais, recursos da ficha e usos de itens e atividades. Ficam de fora PV, Dados de Vida, PV temporários, Salvaguardas Contra a Morte, Exaustão, preparação de magias, efeitos que acabam no Descanso Longo, consumíveis, recuperação diária ou ao amanhecer, Pact Magic e o que já volta no Descanso Curto.

A **Espera do Homebrew de Descanso Curto** usa o relógio do servidor e começa em 5 minutos. Ela limita só a recuperação extra; o Descanso Curto nativo sempre continua. Com 0, a regra vale em todo Descanso Curto, e as travas ainda impedem cliques repetidos. Cada resultado vai para o chat, para conferência.

Os **Testes Ocultos de Perícia e Ferramenta** são outra opção homebrew, de imersão. A janela nativa de rolagem não muda, mas a mensagem final vai para o chat como rolagem às cegas. Vale para quem quer que clique, jogador ou Mestre; o Mestre vê o resultado completo e os jogadores não. Salvaguardas, ataques, dano, Iniciativa, rolagens de magia e o modo de chat do usuário não mudam.

<p align="center">
  <img src="assets/tutorial/rest-management.png" alt="Ação opcional de Descanso Longo no Character Keeper" width="780">
</p>

### Dádivas Épicas de Presente

Quando a opção está ativada, o Mestre pode conceder Dádivas Épicas pendentes a personagens de jogador, nas mesmas ferramentas usadas para conceder níveis.

**Só para Personagens Elegíveis** vem ativado e reserva a concessão para o nível 20. Desligue para recompensar um feito épico em qualquer nível: a Ferramenta mostra o nível de cada personagem e avisa antes de conceder. Só o nível é dispensado. Os outros pré-requisitos e a proteção contra repetição continuam, e a Dádiva Épica do nível 19 ainda vem com a Subida de Nível. Um personagem com uma Subida de Nível aberta a conclui primeiro.

Presentes pendentes podem ser revogados antes do resgate. Dádivas já aplicadas ficam na ficha, mesmo que novas concessões sejam desativadas.

### Tutorial Inicial

O Character Builder tem um tutorial de várias páginas, diferente para Mestre e jogador, que abre quando cada **usuário** entra pela primeira vez em um mundo com o módulo ativo.

#### Guia do Mestre

O tutorial do Mestre mostra:

- como começar a criação pelo botão dourado da ficha;
- como conceder níveis, um a um ou em grupo;
- os descansos com o Character Keeper;
- as gravações protegidas;
- as fontes de conteúdo e as configurações.

#### Guia do Jogador

O tutorial do jogador mostra:

- como começar um personagem vazio que foi atribuído a ele;
- como reconhecer uma Subida de Nível pendente;
- o que dá para mudar em Descansos Curtos e Longos;
- as ferramentas do grimório, quando o usuário é dono de um Wizard.

#### Controles do tutorial

Cada usuário tem a própria preferência **Não Mostrar o Tutorial Inicial**, guardada na conta dele no Foundry. A escolha de um não afeta outro, mesmo no mesmo navegador.

O tutorial pode ser aberto à mão em **Configurações do Character Builder → Abrir Tutorial Inicial**.

O Mestre também tem **Mostrar o Tutorial Inicial a Todos Uma Vez**. Essa ação limpa a preferência de todos os usuários e abre o guia certo para cada um: na hora para quem está conectado e no próximo acesso para os outros.

## Para os Jogadores

### Sua ficha

1. Abra o personagem que o Mestre atribuiu a você. Em uma ficha vazia, o botão dourado começa a criação.
2. Quando o Mestre concede um nível, uma seta aparece na ficha. Clique nela para avançar.
3. Quando você descansa, o Character Keeper abre se sua classe tem algo para mudar, como magias preparadas. Você pode mudar ou só continuar o descanso.
4. Wizards também têm um botão para o grimório. Eldritch Knights gerenciam os War Bonds pela atividade Bond with Weapon.

<p align="center">
  <img src="assets/tutorial/level-up-ready.png" alt="Seta de Subida de Nível disponível na ficha" width="780">
</p>

### Como fazer escolhas

- O número ao lado de um título é o que ainda falta escolher. **1 / 2** quer dizer que falta uma escolha.
- Clique no nome ou no ícone de uma opção para ler sobre ela. A caixa ou a lista é que a seleciona.
- As **trocas** têm duas listas: à esquerda o que sai, à direita o que entra. Deixe as duas vazias para manter o que você tem.
- **Já conhecido** marca uma magia que você tem por outra origem. Você ainda pode pegá-la, porque cada origem tem a própria cópia.
- Os campos de busca ignoram maiúsculas e acentos. As opções escondidas pela busca continuam selecionadas.
- Um aviso pequeno com uma barra mostra que a janela está trabalhando. Espere a próxima tela; outros cliques não fazem nada até lá.

### Criação de Personagem Guiada

A criação ocupa a tela ao lado do chat, então suas rolagens e a conversa continuam à vista. **Voltar** e **Continuar para** ficam juntos no alto, as etapas à esquerda, as escolhas no meio e os detalhes à direita. Em uma tela pequena, os detalhes vão para baixo das escolhas.

- **Deixe o mouse sobre uma opção** para ler sobre ela em **Detalhes**. O clique faz o que sempre fez.
- **Ver o mapa** esconde o Character Builder e guarda suas escolhas. Um botão na parte de baixo da tela o traz de volta.
- **Janela** transforma a tela cheia em uma janela que você pode mover e redimensionar, e **Tela cheia** desfaz isso. O Foundry lembra o que você prefere em cada navegador.
- Fichas, pedidos de rolagem e confirmações que abrem durante a criação aparecem na frente dela.

As etapas seguem uma ordem: **Valores de Atributo e Antecedente → Espécie → Classe → Magias → Equipamento → Revisão**. Cada uma tem um único botão, **Continuar para** a próxima, que diz quantas escolhas faltam. Você pode abrir qualquer etapa para ler e pesquisar, mas só pode concluí-la depois das anteriores. O menu marca cada etapa como **Concluído**, **Atual** ou **Somente Consulta**.

A criação inclui:

- nome do personagem;
- **Valores de Atributo e Antecedente**: os valores base, o antecedente e o bônus dele, distribuído com + e − ao lado de cada atributo elegível;
- **Espécie** e, dentro dela, **Características de Origem**: todas as escolhas do antecedente (à esquerda) e da espécie (à direita), como perícias, ferramentas, idiomas, talentos, linhagens e suas magias;
- **Classe** e, dentro dela, **Características de Classe**: todas as escolhas da classe no nível 1 (à esquerda) e o que ela dá sem escolha (à direita);
- seleção de magias;
- equipamento inicial e loja;
- revisão;
- a gravação protegida em Finalizar Personagem.

As escolhas são listas dentro de grupos que podem ser recolhidos, com o atributo de conjuração de uma linhagem ao lado dela. O que uma opção pede abre logo abaixo: Pact of the Tome, por exemplo, pede seus truques e rituais em Características de Classe, assim como as ordens que dão um truque a mais ao Cleric e ao Druid. Tudo é lido dos dados nativos de Advancement das fontes ativadas. As escolhas ficam no plano até você continuar; o D&D5e então as aplica ao rascunho, e nenhuma janela nativa de avanço abre. Uma opção que o personagem não pode ter continua visível com o motivo. Rascunhos de versões anteriores mantêm Valores de Atributo, antecedente, espécie e classe, e pedem as escolhas deles de novo.

Toda lista abre do mesmo jeito, no Character Builder, no Character Keeper e nas configurações: um campo de busca no alto e um ícone em cada opção, com um motivo curto quando ela está bloqueada. Uma opção sem ícone próprio mostra o da característica que pede a escolha. Digite para pesquisar ou use as setas, **Enter** e **Escape**.

A **Seleção de Magias** tem um campo de busca e um filtro por escola para todas as listas. Os cartões dizem quais magias vão para a ficha, quantas começam preparadas e quando mudam. Clerics e Druids escolhem as magias preparadas na lista completa, e Wizards, entre as que colocaram no grimório. Quando os dados da classe não dizem como ela prepara magias, só as magias escolhidas entram, uma pode ser trocada quando a classe ganha um nível, e a tela avisa isso.

Os métodos dos Valores de Atributo são Compra de Pontos, Conjunto Padrão, Conjunto Personalizado definido pelo Mestre, conjuntos rolados e, se o Mestre permitir, Manual. Nos conjuntos, cada um dos seis valores só pode ser usado uma vez. Escolher em um atributo um valor que já está em outro o move para lá, e o atributo anterior volta para `— Selecione —`; os dois não trocam de valor entre si. Você também pode limpar um campo escolhendo `— Selecione —`. Valores iguais contam como valores separados.

No método **Manual**, digite um valor de 1 a 30 e aperte **Tab** ou **Enter** para ir ao próximo atributo. Um número fora dos limites mostra um aviso e deixa os outros valores como estão. O aumento do antecedente continua parando em 20.

Com **Rolar**, cada botão em **Conjuntos Rolados** mostra o nome e os seis resultados em uma linha. Se o Mestre permite mais conjuntos do que cabem, role a linha para o lado. Escolha um conjunto e use normalmente as listas dos seis atributos.

Você pode rever qualquer etapa confirmada e fechar a janela para continuar depois. Mudar um antecedente, uma espécie ou uma classe já confirmados mostra antes o que fica e o que se perde. As respostas das outras origens ficam, e magias e equipamento voltam se ainda forem válidos. Outro antecedente ou outra classe reabre o Equipamento Inicial, e outra classe também reabre a Seleção de Magias. Se uma escolha mantida deixar de ser permitida, a etapa dela abre para revisão. Mudar só um Valor de Atributo ou uma escolha mantém todo o resto.

Nos pacotes iniciais, escolha equipamento comum do tipo pedido. Um Holy Symbol oferece Amulet, Emblem ou Reliquary quando existem. Se uma escolha salva ficar indisponível, reabra o Equipamento Inicial, troque essa escolha e confirme. As concessões fixas e as compras da loja são separadas.

Depois de recarregar o Foundry, o rascunho é recuperado pela ficha de origem. O Character Builder também impede várias janelas de criação para a mesma ficha e guarda rascunhos duplicados para o Mestre inspecionar, em vez de apagar um trabalho que talvez dê para recuperar.

As configurações do Mestre oferecem o Conjunto Personalizado sugerido pelos Dungeon Dudes (17, 15, 13, 12, 10, 8). Aplicá-lo preenche os campos editáveis, e é preciso salvar.

#### Comprar equipamento inicial extra

1. Escolha o equipamento da classe e do antecedente e abra **Equipamento Inicial → Abrir Loja**. Comprar é opcional. Os pacotes da classe e do antecedente mantêm os próprios documentos de origem.
2. Use uma categoria junto com o campo de busca. Clique em um item para ver o documento que você vai receber. A loja tem equipamento comum: barracas, corda, rações, cantis, ferramentas, munição, focos de conjuração e sete pacotes de aventura.
3. Use **Adicionar ao Carrinho** e os botões de quantidade para mudar o pedido. O número entre parênteses depois do nome é o tamanho do lote. Por exemplo, duas compras de **Arrows (20)** entregam 40 flechas. Dois Explorer's Packs viram recipientes separados, cada um com seu conteúdo.
4. Escolha **Finalizar Compra** para aplicar o pedido ao rascunho. **Voltar ao Equipamento** guarda as mudanças pendentes para rever. Se mudar o pedido, finalize de novo antes de confirmar o equipamento. Para devolver um item, reduza a quantidade e finalize o carrinho revisado.

A loja procura cada item elegível primeiro no compêndio **Player's Handbook (2024) → Equipment**, se estiver ativado. Se não achar, usa **SRD 5.2 Modern → Equipment** para aquele item. Sem o PHB, o SRD funciona sozinho. O documento escolhido define ícone, detalhes, preço e conteúdo. Outros compêndios, projetos, itens mágicos, poções de cura e cópias guardadas dentro de pacotes ficam fora da loja. Essa ordem não muda, mesmo que você coloque o SRD acima do PHB na **Prioridade das Fontes**.

Cada arma e cada recipiente entra no inventário como um item próprio, tanto da loja quanto dos pacotes iniciais. Munição e outros suprimentos ficam em uma pilha só, assim como as armas de arremesso que não são Light, como um conjunto de Javelins.

Se a loja estiver vazia, peça ao Mestre para conferir os dois compêndios Equipment em **Configurar Fontes de Conteúdo** e o acesso do jogador. Você ainda pode confirmar os pacotes iniciais e guardar o ouro não gasto. Se um carrinho antigo tem um item que saiu da loja, ou cujo preço ou lote mudou, a loja marca a linha. Uma compra concluída mantém o recibo original. Para enviar um pedido revisado, remova a linha marcada e, se quiser, adicione a oferta atual.

O rascunho recebe na hora o bônus do Mestre, soma o dinheiro da classe e do antecedente quando eles são escolhidos e guarda tudo, mesmo que o jogador não abra a loja nem compre nada. O Ouro do Antecedente Personalizado é de 50 PO por padrão e aceita qualquer número inteiro a partir de zero (0 desativa a concessão). Ele vale quando um antecedente personalizado é escolhido, sem reescrever um antecedente que já está na ficha nem o registro do equipamento dele.

### Subida de Nível

A Subida de Nível ocupa a tela ao lado do chat, com o mesmo layout e os mesmos botões da criação: **Voltar** e **Continuar para** no alto, as etapas à esquerda, as escolhas no meio e **Detalhes** à direita. **Ver o mapa** e **Janela** funcionam do mesmo jeito. **Este nível**, à direita, mostra o que você já escolheu. Em uma tela pequena, ele vai para baixo das etapas.

A seta na ficha abre uma única janela para cada personagem. Se a Subida de Nível já está aberta, ou escondida para mostrar o mapa, a seta a traz de volta como você a deixou.

O menu à esquerda mostra só as etapas que o novo nível tem:

| Etapa | O que você escolhe |
| --- | --- |
| **Classe** | A classe que avança, ou uma classe nova quando a multiclasse é permitida |
| **Progressão de Classe** | Pontos de Vida, a subclasse e o talento ou os Valores de Atributo |
| **Características de Classe**, dentro de Progressão de Classe | Perícias, Especialização, maestrias, estilos de luta, manobras, runas, Invocações Místicas, Metamagia, formas de fera e suas trocas, com tudo o que cada uma pede |
| **Magias** | Truques e magias novos, magias preparadas, trocas de truque e de magia, e o atributo de conjuração do que sua espécie deu |
| **Revisão** | Tudo o que vai mudar na ficha, antes de **Aplicar Subida de Nível** |

Cada tela tem um único botão, **Continuar para** a próxima etapa. A nota dele diz quantas escolhas faltam. O botão **Voltar** e o menu levam a uma etapa anterior e mantêm o que você marcou. Uma escolha só é pedida de novo quando uma mudança anterior deixa de permiti-la.

- **Pontos de Vida.** Fique com a média ou role, quando o Mestre permite. A rolagem fica travada: reiniciar a Subida de Nível mantém o número.
- **Espaços de magia.** A barra abaixo dos Pontos de Vida mostra o que muda neste nível. Com mais de uma classe conjuradora, os espaços compartilhados podem ser de um círculo maior do que as magias que esta classe pode aprender. O Pact Magic tem os próprios espaços.
- **Subclasse.** A lista fica à esquerda. Ao lado estão as escolhas que ela pede, o que ela dá agora e o que vem depois. O texto dela fica em **Detalhes**, onde **Detalhes Completos** abre a página do livro quando o módulo tem uma.
- **Talento ou Valores de Atributo.** O aumento de atributo de um talento fica na mesma tela, ao lado da lista, e o texto dele fica em **Detalhes**.
- **Magias.** Pesquise pelo nome e filtre por círculo e escola. **Você ganhou** mostra o que veio sem escolha, com a origem. Clerics, Druids, Paladins e Rangers preparam da lista da classe, e Wizards, do grimório. Bards, Sorcerers e Warlocks aprendem magias que ficam sempre prontas.
- **Vagas vazias.** Se você ainda pode preparar magias, um aviso diz isso, e você pode continuar mesmo assim.
- **O que uma opção pede abre logo abaixo dela.** Agonizing Blast pede o truque, Pact of the Tome pede os truques e rituais, Blessed Warrior pede os truques e Fey-Touched pede a magia, tudo no lugar em que você os escolhe.
- **Suas Invocações**, no topo de Características de Classe, lista as Invocações que você tem, com o truque que cada uma melhora. **Mudar truque** pega a mesma Invocação de novo para outro truque. Essa é a única troca de Invocação do nível.
- **Aprender Agora.** O truque de uma Invocação pode ser um que você ainda não tem, quando o nível dá um truque novo. Ele já vem marcado em Magias.
- **Um truque melhorado que sai.** Quando você troca um truque que Agonizing Blast, Repelling Blast ou Eldritch Spear melhora, um campo abaixo da troca pede o novo. O mesmo acontece quando você troca o Pact of the Tome. Sem um truque que sirva, a Invocação fica sem alvo, e você pode escolher um em um nível futuro. Isso não gasta a troca de Invocação.

A ficha não muda até você gravar. Os espaços de magia novos entram prontos para usar, e os gastos continuam gastos.

Na **Maestria em Arma**, pesquise pelo nome e combine Corpo a corpo ou À distância com Simples ou Marcial. Selecione uma arma de novo para tirá-la. Limpar reinicia os filtros e mantém suas escolhas.

#### Compare classes antes de gravar

Em **Subir de Nível → Classe → Adicionar Multiclasse**, clique no cartão de uma classe elegível. O texto dela abre em **Detalhes**, e nada é gravado ainda: clique em outro cartão para mudar. Se houver identidades do Warcraft, use os botões no alto da lista de classes para compará-las com a classe base. Quando estiver pronto, clique em **Confirmar**, no alto da tela, com o nome da classe mostrada. Para uma classe que o personagem já tem, clique em **Avançar** no cartão dela. Um Dado de Vida rolado continua travado quando você reinicia a escolha de classe.

### Identidades e magias do Warcraft

Ative o módulo Warcraft e os pacotes correspondentes nas **fontes de conteúdo do D&D5e**. Um Wizard pode aprender uma magia elegível de Mage sem mudar de identidade. O mesmo vale para Cleric e Priest, Ranger e Hunter, Fighter e Warrior, e Barbarian e Shaman. O personagem ainda precisa da característica de conjuração, do círculo de magia e do modo de aquisição certos. O nome de uma classe, sozinho, não dá nenhuma característica de subclasse.

| Lista de magias exclusiva | Progressão exigida |
| --- | --- |
| Death Knight | Paladin com Oath of the Ebon Blade |
| Demon Hunter | Ranger com a subclasse Demon Hunter |
| Evoker | Sorcerer com Draconic Sorcery e a identidade Evoker do Warcraft |

Um Wizard especializado em Evocation não se qualifica para as magias do Evoker do Warcraft. As concessões de espécie e de características seguem as próprias origens. Por exemplo, um Paladin sem a progressão de Death Knight não pode escolher Death Grip como magia comum da classe.

Com a fonte de magias do Warcraft ativa, procure Create Food and Water, Flame Strike e Heroes' Feast na lista do Wizard. Na lista do Cleric, procure Mind Sliver, Blur, Levitate, Haste, Summon Undead, Dominate Person e Dominate Monster. O documento da magia precisa estar em um pacote ativado. Cada magia aparece uma vez e segue as regras normais de aprender ou preparar.

### Como invocar a montaria do Death Knight

No nível 5 de Paladin, abra a magia **Find Steed** concedida pelo **Faithful Steed** do Warcraft. Na versão em português, escolha **Invocar Montaria Undead** para gastar um espaço de magia ou a opção de **conjuração grátis** para usar a da característica. As versões normal e Undead dividem o mesmo uso grátis. As opções originais de montaria continuam disponíveis. Se um Death Knight existente não tem a opção Undead, peça ao Mestre ativo para verificar a ficha em **Correções e Migrações**.

### Character Keeper e Descansos

Depois de um **Descanso Longo** nativo bem-sucedido, o Character Keeper ainda encerra qualquer concentração que restar, mas não apaga efeitos só porque têm duração. O Foundry VTT 14 conta segundos, minutos, horas e dias pelo Tempo do Mundo; o Character Builder só remove um efeito no Descanso Curto ou Longo quando ele declara que acaba nesse descanso. Um efeito de 10 horas, portanto, sobrevive a um Descanso Longo de 8 horas com o tempo que lhe resta.

O Character Keeper só abre antes de um Descanso Curto ou Longo quando o personagem tem uma ação opcional suportada para aquele descanso.

Alguns exemplos:

- rever as magias preparadas no Descanso Longo, quando a regra permite;
- trocar a Maestria em Arma;
- mudar o terreno do Circle of the Land;
- trocar um truque;
- manutenção do Pact of the Tome e do Warlock;
- trocar formas do Wild Shape;
- mudar a Spell Mastery;
- outras rotinas de classe que a versão atual suporta.

O jogador pode fazer uma mudança ou continuar o descanso sem mudar nada. A recuperação normal, os espaços de magia, os usos, os dados, os efeitos e as atividades continuam com o sistema D&D5e. O Character Keeper só guarda as escolhas de preparação ou manutenção no momento em que a regra permite e as grava depois que o descanso é concluído.

#### Preparação de magias no Descanso Longo

O Character Keeper oferece **Preparar Magias de &lt;Classe&gt;** no Descanso Longo para as classes que podem trocar a lista inteira: **Cleric, Druid e Wizard**. Uma classe com recurso próprio de conjuração e lista preparada, como o Xamã, usa a mesma ação, a não ser que o texto dela permita só uma troca. Paladin e Ranger usam a ação separada **Trocar Magia de &lt;Classe&gt;**, uma por outra. Enquanto um deles tem vagas na lista preparada, a ação passa a ser **Preparar Magias de &lt;Classe&gt;**: ela preenche as vagas e troca no máximo uma magia já preparada.

A configuração do mundo **Gerenciar a Preparação de Magias do Descanso Longo com o Character Keeper** vem ativada. Com ela, os jogadores fazem essas mudanças comuns pelo Character Keeper; a preparação direto na ficha também segue a regra da Integridade da Ficha. O Mestre e as gravações autorizadas do Character Builder não têm restrição. A mudança só vai para a ficha depois que o Descanso Longo nativo termina. Cancelar o D&D5e ou o Rest Recovery antes disso deixa a lista preparada como estava.

Em um personagem multiclasse, cada classe é separada. Cleric, Druid, Paladin e Ranger reveem as próprias magias comuns; o Wizard revê só as magias de Wizard de 1º círculo ou superior que estão no grimório. Truques ficam fora desta tela. Magias Sempre Preparadas e outras concedidas por características aparecem travadas, só para informação, e não contam no limite. As magias que o Wizard ganha pelos traços Savant são magias comuns do grimório e podem ser preparadas.

O acesso às magias e o momento de preparar são regras separadas. O **Ranger** tem acesso à lista completa, com um ritmo próprio: a criação define a lista preparada inicial, as Subidas de Nível acrescentam só as vagas novas, e o Descanso Longo oferece a opção **Trocar Magia de Ranger**, que troca exatamente uma magia comum preparada por outra não preparada. As magias Sempre Preparadas de classe e subclasse ficam fora desse limite e não podem sair nessa troca. Bard, Sorcerer e Warlock aprendem e preparam na Subida de Nível e também são protegidos de mudanças diretas na preparação. O **Memorize Spell** do Wizard é uma ação do Descanso Curto: a partir do nível 5 de Wizard, o Character Keeper permite trocar exatamente uma magia comum preparada, de 1º círculo ou superior, por outra que já está no grimório. Truques e magias Sempre Preparadas ou concedidas por características ficam de fora, e o total de preparadas não muda.

#### Manutenção de características

O Character Builder usa os itens, as atividades, os efeitos ativos e os contadores nativos do D&D5e como fonte da mecânica e oferece telas de manutenção onde o ciclo nativo é incompleto ou fácil de errar.

- **Fighter — Eldritch Knight: War Bond.** Usar a atividade nativa **Bond with Weapon** abre **Gerenciar War Bonds**, no lugar do ciclo nativo incompleto, que fica só no chat. A tela lê a quantidade de vínculos da característica, usa a atividade Enchant nativa para validar e aplicar os vínculos nas armas elegíveis, permite quebrá-los e acerta `uses.spent`. Se um uso continua gasto depois que a arma vinculada some, a vaga aparece como **Vínculo Quebrado**, e o jogador decide se a troca ou libera. **Summon Weapon** continua nativo. A mesma tela está no Character Keeper, no Descanso Curto.
- **Wizard — Memorize Spell.** No Descanso Curto, Wizards elegíveis recebem duas listas com rolagem: as magias comuns preparadas e as não preparadas de 1º círculo ou superior do grimório. É preciso escolher uma de cada lado, e a troca acontece depois que o Descanso Curto nativo termina.
- **Warlock — Fiend Patron: Fiendish Resilience.** No Descanso Curto ou Longo, o Character Keeper mostra as resistências a dano que já vêm como efeitos na característica. Confirmar deixa ativo só o efeito escolhido e desativa as outras opções de Fiendish Resilience.

#### Decisões durante o descanso

No Descanso Curto, o Character Keeper também mostra decisões opcionais fáceis de esquecer, sem virar um segundo sistema de descanso. Só aparecem as ações que o personagem pode usar: se houver mais de uma, todas aparecem juntas, e a recuperação automática que não pede decisão não é repetida.

- **Arcane Recovery** e o **Natural Recovery** do Circle of the Land usam a mesma tela de escolha de espaços de magia. Ela lê os máximos reais dos espaços do 1º ao 5º círculo, respeita a soma de círculos da característica e gasta o contador de uso nativo, sem criar um recurso do Character Builder.
- **Sorcerous Restoration** guarda a intenção do jogador e só depois do Descanso Curto bem-sucedido chama a atividade nativa de **Restaurar Pontos de Feitiçaria**. A fórmula e o gasto da Font of Magic continuam com o D&D5e.
- Use **Magical Cunning** direto na ficha do Warlock quando quiser fazer o rito. O Descanso Curto normal já restaura o Pact Magic pelo D&D5e.
- **Características que terminam um Descanso Curto.** Uma característica com a ativação nativa **End of Short Rest** que devolve algo, como a *Recuperação Espiritual* quando o módulo dela traz essa ativação, é oferecida se tem um uso disponível e algo foi gasto. O jogador usa ou guarda. A atividade da própria característica roda depois do Descanso Curto. O Phantyr 1.4.0 não tem essa ativação, então nada é oferecido nele.

### Grimório do Wizard

Wizards elegíveis recebem um botão para gerenciar o grimório.

A cópia de magias pode:

- encontrar magias escritas e pergaminhos elegíveis;
- mostrar custo, tempo e o teste de Arcanismo exigido na configuração;
- explicar as consequências de uma falha antes da confirmação;
- proteger a operação final com uma gravação que trava a tela;
- impedir janelas de confirmação duplicadas e envios repetidos.

<p align="center">
  <img src="assets/tutorial/wizard-spellbook.png" alt="Botão para gerenciar o grimório do Wizard" width="780">
</p>

## Referência

### Assistência de Regras

O Character Builder tem uma camada opcional, controlada pelo Mestre, chamada **Assistência de Automação de Regras**. Ela vem desativada e ajuda jogadores novos a não esquecer bônus e efeitos passivos que o sistema D&D5e não aplica por completo.

As configurações têm uma opção principal e **Configurar Regras de Assistência**, onde o Mestre liga e desliga cada regra. Desligar a opção principal pausa tudo sem apagar as escolhas, e cada mundo pode desligar só as regras que outro módulo de automação já cobre.

A lista atual inclui:

- Great Weapon Fighting;
- Thrown Weapon Fighting;
- Cleric — Blessed Strikes: Potent Spellcasting;
- Druid — Elemental Fury: Potent Spellcasting;
- Wizard — Empowered Evocation;
- Bard — Bardic Inspiration: escolha e gasto depois da rolagem, sem revelar o resultado;
- Aplicação do Efeito de Mage Armor, incluindo Armor of Shadows;
- Vínculo Nativo dos Truques de Warlock;
- Paladin — Lay on Hands: Remove Poison;
- Modificadores de Rolagem por Contexto;
- Dano extra ligado a um alvo (Hunter's Mark / Hex);
- Bard — Cutting Words: assistência da reação manual;
- Concentração e Efeitos Dependentes;
- Limpeza das Fichas Temporárias de Transformação;
- Druid — Ciclo de Retorno do Wild Shape;
- Proteção de Nível dos Perfis de Invocação;
- Assistência de Maestria em Arma no Chat;
- Exigir Munição (desativada por padrão);
- Golpes de Raspão (desativada por padrão).

A assistência nos modificadores usa os pontos de extensão nativos do D&D5e e muda só a rolagem atual. A assistência de dano da Maestria em Arma publica mensagens nativas `DamageRoll` a partir da arma de origem, sem editar a fórmula dela. A assistência de efeitos reaproveita o efeito ativo que a magia ou característica já traz. A Assistência de Regras nunca cria armas, magias ou atividades duplicadas, comandos de chat substitutos ou edições permanentes de fórmula.

A assistência de Bardic Inspiration só age quando o efeito nativo oficial já está presente, e a decisão do jogador **não depende do sucesso ou da falha**, que ficam ocultos. Toda jogada de ataque, teste de atributo, de perícia ou de ferramenta e salvaguarda elegível recebe a mesma janela pequena, **Usar** ou **Guardar**, enquanto o efeito estiver disponível. O jogador vê só o total e o dado de Inspiration; CA, CD, Sucesso e Falha ficam com o Mestre, como no D&D5e. A janela é transparente, não embaça a tela, pode ser arrastada, fica por cima e bloqueia outras ações até a resposta. O uso original da Bardic Inspiration não é gasto de novo. Efeitos que vêm de itens ficam com o Item Creator.

Quando o dado é usado, a mensagem pública mostra só o total original, o bônus e o total final. O Mestre recebe, em particular, o alvo e o resultado, quando existem.

Outros módulos que agem depois da rolagem podem se coordenar por `game.modules.get("dnd5e-character-builder").api.rollResolutionQueue`. O protocolo v2 mantém `Symbol.for("dnd5e.roll-resolution-queue.v1")` por compatibilidade e acrescenta os métodos `markPending`, `finalize`, `getResolution` e `waitForFinalized`. A resolução nativa termina primeiro, o Character Builder usa a fase `character` (prioridade 200) e os módulos de itens usam a fase `items` (prioridade 300). A fila pode guardar `target` e `succeeded` internamente, para coordenação e para o Mestre, mas nenhum módulo deve usar um resultado oculto para decidir se uma pergunta aparece ao jogador.

O Mage Armor é aplicado sozinho a um alvo elegível depois de um uso bem-sucedido. O alvo não pode estar com armadura leve, média ou pesada equipada; roupas e escudos não impedem o efeito. Conjurar de novo renova o efeito nativo em vez de empilhar outro, e equipar uma armadura encerra o Mage Armor. O Armor of Shadows sempre vale para o Warlock que usa a Invocação.

Ative o **Vínculo Nativo dos Truques de Warlock** para manter Agonizing Blast, Repelling Blast e Eldritch Spear nos truques elegíveis de Warlock. Escolha um truque que cause dano para Agonizing Blast, um truque de ataque para Repelling Blast ou um truque de dano com pelo menos 10 pés de alcance para Eldritch Spear. Invocações diferentes podem usar o mesmo truque. Repetir uma Invocação exige outro truque. O movimento em combate depende das suas automações.

Com o Pact of the Legion, abra Find Familiar e use a opção de invocar o Fel Imp ou, com Call of the Void, o Voidwalker. Essas invocações do Warcraft usam uma ação Magic, sem espaço de magia, e o tipo de criatura Fiend. A invocação comum mantém as próprias opções.

A **Assistência de Maestria em Arma no Chat** completa o cartão nativo de ataque do D&D5e, em vez de criar outro. A elegibilidade vem de `WeaponData.masteryOptions` da ficha; quando o D&D5e oferece mais de uma maestria, vale a que foi registrada na jogada de ataque, não a padrão da arma. Cada maestria suportada aparece como um link pequeno para a referência do D&D5e. Graze acrescenta um botão de dano só depois de um erro comprovado, Cleave acrescenta um botão de dano próprio ao lado dos controles nativos, e Topple pode mostrar só a CD final calculada. Vex, Sap, Nick, Push e Slow continuam só com o link. O serviço não guarda alvo, turno, distância nem economia de ações.

**Exigir Munição** vem **desativada**. Ativada, ela confere as opções de munição nativas do D&D5e no ataque de uma arma com a propriedade Ammunition. Se nenhuma opção tem quantidade disponível, o ataque é cancelado antes da rolagem, com um aviso de que não há munição elegível no inventário. Se há munição, o Character Builder sai do caminho, e a janela de ataque do D&D5e cuida da munição já selecionada e das alternativas.

O Character Builder **não** escolhe munição, não guarda preferências, não gasta quantidade, não calcula bônus de munição mágica, não muda o dano, não mostra quanto resta nem aplica efeitos de munição especial. Tudo isso é do D&D5e 6.x. A antiga automação própria de munição foi removida, não migrada.

Os **Golpes de Raspão** vêm **desativados**. Ativados, **Configurar** mostra quatro faixas fixas em torno da CA do alvo: `>= +1`, `0`, `-1` e `<= -2`. Cada faixa pode ser ligada separadamente e usa um dos multiplicadores de dano nativos: `0`, `¼`, `½` ou `1`. O padrão é `1`, `½`, `¼` e `0`. Faixas desmarcadas mantêm o acerto ou erro normal do D&D5e, e os críticos e falhas críticas nativos sempre têm precedência. O multiplicador é resolvido para cada alvo, então um ataque em vários alvos pode ter multiplicadores diferentes contra CAs diferentes. O Character Builder não calcula nem aplica o dano reduzido: resistência, vulnerabilidade, arredondamento, mudança de PV e a aplicação final continuam com o D&D5e.

O `Remove Poison` do Lay on Hands espera a atividade nativa terminar e gastar os 5 pontos normais, e então remove só a condição nativa `Poisoned` do alvo registrado. Ele nunca procura nem apaga outros efeitos.

Os **Modificadores de Rolagem por Contexto** servem para qualquer origem e não ficam gravados. Um efeito ativo pode declarar uma fórmula, vantagem ou desvantagem para as rolagens do dono ou para as rolagens feitas contra ele. A declaração é avaliada na rolagem e no alvo atuais, e o modificador nunca é escrito no atacante, na arma ou na ficha. O Blade Ward 2024 é o primeiro caso de rolagem recebida: enquanto o efeito ligado à concentração está ativo, um ataque contra o conjurador recebe `-1d4`. Penalidades que dependem de salvaguarda podem usar o mesmo recurso depois de aplicadas ao alvo. Sem alvo selecionado, nenhum modificador é presumido.

O **dano extra ligado a um alvo** cobre o dano que existe porque uma criatura marcou ou amaldiçoou outra. O módulo descobre pelo efeito quem controla a marca, exige que essa ficha seja a atacante e que o alvo marcado seja o único selecionado, e então soma a atividade de dano da própria origem ao ataque nativo. Hunter's Mark usa `Bonus Mark Damage`, ou a versão melhorada do Foe Slayer quando existe; Hex usa `Bonus Hex Damage`. As fórmulas e os tipos de dano vêm da origem, sem ficar fixos nas armas. O Hunter's Mark segue o caminho nativo de aplicação. O Hex usa um caminho próprio de compatibilidade, porque o D&D5e 5.3.3 podia criar a mensagem de uso sem a bandeja de efeitos: depois de usar a atividade do Hex que declara os seis efeitos da maldição, o Character Builder mostra as mesmas opções `Hexed Strength/Dexterity/Constitution/Intelligence/Wisdom/Charisma` da origem, aplica o efeito escolhido ao alvo registrado e o liga à concentração. Ele não recria a desvantagem nem a fórmula de `1d6`.

**Cutting Words** continua sendo uma decisão manual do Bard. Ele seleciona uma criatura hostil para reduzir a jogada elegível mais recente dela (ataque, atributo, perícia ou ferramenta), ou um aliado para preparar uma redução contra a última mensagem de dano pendente. No D&D5e 6.x, o registro de rolagens recentes lê os tipos nativos das mensagens (`attack`, `check` e `damage`), não marcas antigas nem o HTML do chat. A elegibilidade não depende de acerto ou sucesso; isso fica com o Mestre. Nas rolagens de d20, vale o `currentTotal` final da fila compartilhada, então modificadores de itens já resolvidos entram exatamente uma vez antes de Cutting Words subtrair o dado. A CA, a CD e o resultado ocultos nunca são expostos. No dano, a ordem é a simplificada aprovada para a campanha: o D&D5e calcula o dano final e Cutting Words subtrai o dado logo antes de mudar os PV e os PV temporários. Nenhuma pergunta automática depende do sucesso. Cutting Words gasta a mesma reserva nativa de Bardic Inspiration.

O Character Builder também publica um **evento de consumo de recursos** versionado, depois que o D&D5e termina o consumo de uma atividade. Outros módulos podem usar `api.resourceEvents` para saber qual reserva mudou e qual item ou atividade causou a mudança. De propósito, isso não quer dizer que um efeito de Bardic Inspiration foi dado a alguém.

**Concentração e Efeitos Dependentes** deixa o D&D5e responsável pelos documentos de concentração e pela limpeza dos efeitos nos alvos. Uma rolagem de concentração fica pendente até a fila compartilhada chegar ao total final, com o Character Builder e os itens. Se o resultado final ainda falhar, a concentração continua ativa e um cartão de decisão vai para o Mestre no chat. **Manter Concentração** preserva o estado atual; **Encerrar Concentração** chama `Actor.endConcentration()`, e o D&D5e remove os efeitos dependentes normalmente. No fim por Tempo do Mundo, o Foundry é a única autoridade sobre durações; se ele marca o efeito como vencido e a concentração continua lá, o Character Builder confere o estado final e chama `Actor.endConcentration()` uma vez. Ele também corrige um caso do D&D5e em que clicar em um pedido de CD sussurrado, com outra ficha sem concentração selecionada como alvo, rolaria a ficha errada. Efeitos sem concentração não são afetados.

As **invocações gerenciadas** agem depois das atividades nativas Summon do D&D5e e transformam as criaturas invocadas em fichas vinculadas e gerenciadas, sem mudar quantidade, posição, perfis, ataques, CA, PB, dano ou concentração. Elas herdam a posse da ficha que invocou, podem ficar em pastas `<PrimeiroNome> - Companions` e são registradas por invocador, origem, atividade e invocação. Toda invocação nova é acertada para que os PV atuais sejam iguais aos PV máximos finais, depois que o D&D5e calcula perfil, espaço de magia e efeitos; o Character Builder nunca refaz a conta do bônus. Invocações ligadas à concentração seguem a concentração do D&D5e e só são removidas quando o fim dela é confirmado. Regras conhecidas, como Primal Companion, Find Steed, Find Familiar e Mage Hand, continuam automáticas. Em uma invocação genérica sem concentração, usar de novo o mesmo item e a mesma atividade com uma criatura anterior em jogo pergunta só ao Mestre: **Substituir Anterior** ou **Manter as Duas**. Quando uma invocação gerenciada chega a 0 PV, o Mestre decide se ela é removida ou mantida; para o Primal Companion, há também **Gastar Espaço e Reviver**, na criatura existente.

A **Limpeza das Fichas Temporárias de Transformação** (exceto Wild Shape com o DAS Full) completa o retorno nativo do D&D5e quando um jogador, e não o Mestre, cancela uma transformação. Depois que o D&D5e restaura o personagem e o token originais, o Mestre ativo remove só as fichas temporárias cujas marcas nativas provam que pertencem àquela cadeia de transformação. A limpeza vale para as transformações nativas em geral e nunca identifica fichas por nome, tipo, pasta ou dono. Ela nunca apaga as fichas dos personagens originais nem as das formas de origem.

O **Druid — Ciclo de Retorno do Wild Shape** (entregue ao DAS no nível Full) deixa a transformação com o D&D5e. No retorno, o Character Builder zera os PV temporários que restam da forma antes que o D&D5e copie o estado para a ficha original. Quando o dano nativo leva a 0 os PV reais do Druid transformado, ele chama a própria restauração do D&D5e. Perder só os PV temporários do Wild Shape não encerra a transformação, e outras transformações, como Polymorph, não são tocadas.

A **aplicação de efeitos que dependem de salvaguarda** reaproveita a bandeja nativa de efeitos do D&D5e, em vez de aplicar sozinha uma penalidade a partir de um resultado oculto. Nos casos suportados, o Character Builder garante que a atividade de origem mostre um efeito no cartão de uso. O Mestre vê a bandeja e aplica o efeito só aos alvos que falharam. O D&D5e então cria o efeito no alvo e, se a origem usa concentração, o liga a ela por `flags.dnd5e.dependentOn`. O Bane 2024 é o primeiro caso. Se o item oficial já traz o efeito mecânico do Bane, o Character Builder liga esse efeito, sem duplicar o modificador; só um efeito ausente ou vazio recebe o genérico.

Para efeitos entre módulos, o Character Builder oferece `api.contextualRollModifiers` e `api.contextualEffects`. Outros módulos podem registrar um provedor de efeitos ou ligar um efeito a um ciclo sem depender do nome da magia. O símbolo do protocolo é `Symbol.for("dnd5e.contextual-roll-modifiers.v1")`.

A Assistência de Automação de Regras funciona melhor com personagens criados, evoluídos e mantidos pelo Character Builder e pelo Character Keeper. Personagens feitos à mão têm suporte sempre que os dados nativos necessários podem ser identificados, mas os vínculos gerenciados e os acertos automáticos podem ser limitados.

### Magias Sempre Preparadas

O Character Builder trata uma concessão de Sempre Preparada como mais uma origem da mesma magia, não como motivo para deixar duas magias idênticas na ficha.

Na criação ou na Subida de Nível, quando uma classe, subclasse ou característica da classe concede uma magia que a mesma classe já fornece pelo acesso normal, o Character Builder mantém uma só, passa para **Sempre Preparada**, guarda todas as origens e aponta para ela o registro nativo da concessão. A Revisão ainda mostra a característica que concedeu a magia.

Para conjuradores de lista limitada, uma magia escolhida normalmente que se torna Sempre Preparada libera a vaga, e o jogador precisa escolher outra antes de gravar a Subida de Nível. Conjuradores de lista completa recebem só a mudança de preparação, sem uma escolha extra.

O **Paladin's Smite** continua sendo uma característica nativa separada, e a concessão dele completa a única magia **Divine Smite** com a preparação permanente, o uso grátis por Descanso Longo e as atividades criadas pelo D&D5e. As atividades originais com espaço de magia continuam lá, então, depois do uso grátis, a mesma Divine Smite ainda pode gastar espaços normais.

A união é conservadora de propósito. Ela exige a mesma origem da magia e atividades e efeitos equivalentes. Dados sem mecânica, como datas de modificação, são ignorados. Uma concessão nativa só pode acrescentar usos e atividades de conjuração grátis quando ela mesma os declara; outras modificações continuam recusadas. Magias de itens, de classes diferentes, de atributos de conjuração diferentes ou de métodos diferentes ficam separadas. O acerto só acontece em um rascunho ativo e nunca migra personagens existentes por conta própria. Uma concessão de um nível anterior pode ser unida à nova aquisição quando a característica, o UUID de origem, o registro nativo e a procedência na ficha original combinam.

### A janela de avanço do D&D5e

A criação e a Subida de Nível perguntam tudo nas telas do Character Builder. A janela de avanço do D&D5e abre em dois casos: um presente de **Dádiva Épica** e um tipo de escolha que o Character Builder não conhece. Ela usa o mesmo estilo visual.

- **Fontes.** As fontes de conteúdo do D&D5e controlam quais pacotes estão disponíveis. A Prioridade das Fontes define qual cópia elegível aparece quando mais de uma fonte traz o mesmo identificador. As subclasses também precisam combinar com a classe. Se uma fonte recomenda um item, como Skilled, procure o cartão dele acima das escolhas adicionais.
- **Mudar uma escolha.** Use a caixa original ou o botão de remover do item selecionado. Quando você chega ao limite, tire uma escolha para ver de novo as alternativas.
- **Valores de Atributo e talentos.** Quando o avanço da classe oferece os dois, escolha o Aumento de Valor de Atributo e distribua os pontos, ou abra Talentos e escolha um. Mudar de aba limpa a alternativa anterior no rascunho, incluindo os pontos distribuídos ali. O aumento de atributo do próprio talento é um avanço separado.
- **Perícias, ferramentas, idiomas e tamanho.** Clique em qualquer parte do cartão. Os idiomas seguem os grupos da lista nativa. As concessões fixas ficam no personagem. Quando uma escolha não pode usar cartões, o controle nativo continua disponível.
- **Navegador de compêndios.** A ação nativa continua disponível nas seleções abertas que a suportam. Use para ter mais filtros ou se a lista da tela não carregar. Navegadores abertos fora do Character Builder mantêm a aparência de sempre.
- **Pular concessões opcionais.** Esta ação só aparece quando todas as concessões são opcionais e nenhuma está selecionada. As escolhas obrigatórias precisam ser feitas.

#### Como encontrar um talento

1. Abra **Talentos**, quando for oferecido, e expanda **Filtros de talento**.
2. Em **Compêndios**, clique em **Limpar** e marque o pacote que quer ver. Use **Todos** para incluir todos os disponíveis. Se dois livros têm talentos equivalentes, aparece a cópia de maior prioridade entre os pacotes marcados.
3. Escolha uma categoria entre as disponíveis para a etapa.
4. Marque **Qualquer Aumento de Atributo** para achar talentos que aumentam um atributo. O botão de cada atributo alterna entre neutro, incluir (+) e excluir (−). Com Força e Destreza em +, aparece um talento que aumente qualquer um dos dois. Com Constituição em −, some todo talento que possa aumentá-la, mesmo que também aumente Força. O filtro lê os bônus fixos e a distribuição livre de pontos do talento.
5. Pesquise pelo nome e use o quadrado para selecionar. Clique no nome ou no ícone para ler os detalhes. Um talento selecionado sempre pode ser removido. Use **Limpar filtros** para limpar o painel e limpe o campo de busca à parte.

Esses filtros valem só para a escolha atual. As configurações do Mestre, os pré-requisitos e as opções permitidas pela fonte continuam valendo. Se um pacote não aparece, confira a configuração das fontes, seu acesso ao pacote e se ele tem um talento elegível.

### Proteções do avanço

O Character Builder confere as próprias gravações de criação e de Subida de Nível. Não há um assistente separado de reparo nem reparo automático de fichas prontas.

A criação e a Subida de Nível continuam exigindo os pré-requisitos da fonte e as escolhas obrigatórias, protegendo contra concessões duplicadas e de outra origem, conferindo a preparação de magias e garantindo o desfazer e a integridade da gravação. A conferência final só lê o **rascunho ativo** e, na Subida de Nível, compara as faltas novas com a ficha original intacta; ela nunca tenta consertar fichas antigas. O Character Keeper e os descansos opcionais não são afetados.

### Gravações Protegidas

A criação, a Subida de Nível, a multiclasse, o resgate de Dádiva Épica, as mudanças do Keeper e a cópia de magias usam gravações protegidas.

Enquanto uma gravação ou confirmação está ativa:

- janelas de outros módulos não podem tomar o foco;
- envios repetidos são bloqueados;
- as confirmações ficam na frente;
- as mudanças do rascunho ficam isoladas da ficha real;
- a tela só é liberada depois de sucesso, cancelamento ou uma falha tratada.

<p align="center">
  <img src="assets/tutorial/protected-transaction.png" alt="Aviso da gravação protegida da Subida de Nível" width="780">
</p>

### Compatibilidade com outros módulos

O Character Builder foi feito para mundos que podem ter muitos outros módulos no mesmo navegador.

As regras atuais de compatibilidade incluem:

- interceptações pelo libWrapper, sem substituir protótipos diretamente;
- conferência do tipo antes de acessar uma coleção;
- nenhum uso de extensões fora do padrão, como `Array.prototype.first()`;
- funções auxiliares do Handlebars e classes de janela com o prefixo do módulo;
- uma API pública própria em `game.modules.get("dnd5e-character-builder").api`;
- o nome antigo `game.characterBuilder`, mantido para macros da fase beta;
- os eventos nativos de fechamento de janela, mantidos como reserva para a limpeza dos avanços protegidos.

Essas proteções reduzem conflitos, mas os módulos do Foundry ainda dividem o mesmo ambiente JavaScript. Um relato de incompatibilidade que possa ser reproduzido deve trazer a lista completa de módulos ativos.

Veja no [manual completo](docs/Character-Builder-Manual.md#compatibility-and-conflict-reports), em inglês, as notas de compatibilidade e o que incluir em um relato de conflito.

### Escopo e responsabilidade

O Character Builder é responsável por entregar os itens, magias, características, efeitos, posses, avanços, marcas e recursos que as regras e escolhas pedem.

Quando esses recursos estão corretos na ficha, a execução normal (atividades, dano, alvos, efeitos, consumo, recuperação e preparação comum de magias) fica com o Foundry VTT e o sistema D&D5e.

### Suporte e relatos de erro

Em **Game Settings**, no Foundry, há uma linha separada **Apoiar o Criador**, com o botão **Me Pague um Café**. Ela fica fora da janela de configurações do Character Builder de propósito.

Relate problemas que possam ser reproduzidos na página de issues do GitHub:

`https://github.com/hammer-PvP/DnD-5e-Character-Builder/issues`

Um bom relato inclui:

- as versões do Foundry e do D&D5e;
- a versão do Character Builder;
- classe, subclasse e nível atual;
- os passos exatos;
- capturas de tela;
- o JSON exportado da ficha, quando o problema está nos dados dela;
- a lista completa de módulos ativos, quando o erro cita outro pacote ou um arquivo `Bundle.js` gerado.

O histórico de versões está no [CHANGELOG.md](CHANGELOG.md), em inglês.

### Licença e créditos

Copyright © Raphael Andrade.

Veja os termos completos em [LICENSE](LICENSE).
