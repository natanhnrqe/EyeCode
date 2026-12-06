# Auditoria das aulas do EyeCode

6 de dezembro de 2026 · Web Shell · referência `ef384b4` e revisão local de Aulas

## Decisão proposta

**A primeira aula deve colocar a pessoa para executar e alterar Java.** O arquivo que ela lê é o mesmo que pode executar, observar e editar. O painel da aula explica o detalhe que ajuda a dar o próximo passo. O efeito da alteração aparece na saída, nos problemas do compilador ou nas variáveis capturadas.

A base recomendada para **escrever o conteúdo** é o Dev.java. A especificação e a API do Java da versão ensinada servem para **revisar a precisão**. Para **montar atividades**, a referência é o PRIMM, com um exemplo executável, uma mudança guiada e uma situação nova que exige o mesmo raciocínio. O roteiro deve caber na IDE e usar linguagem de conversa. [Dev.java — primeiros passos](https://dev.java/learn/first-steps/first-java-code/) · [Java Language Specification 21](https://docs.oracle.com/javase/specs/jls/se21/html/index.html) · [Sentance, Waite e Kallia — PRIMM](https://eprints.gla.ac.uk/229013/)

A prioridade é corrigir a coerência entre enunciado, starter e verificação. Depois, vale testar três aulas-piloto com o mesmo dock que já funciona na prática. Mais material didático terá valor quando o aluno conseguir distinguir uma tentativa, uma execução bem-sucedida e uma solução que cumpre o objetivo.

## 1. O que está disponível

| Trilha | Tópicos | Itens do roteiro | Aulas cadastradas | Aulas que abrem |
| --- | ---: | ---: | ---: | ---: |
| Java | 11 | 46 | 12 | 8 |
| Algoritmos | 7 | 7 | 0 | 0 |
| Estruturas de Dados | 8 | 10 | 1 | 0 |
| Spring | 9 | 9 | 0 | 0 |
| **Total** | **35** | **72** | **13** | **8** |

As oito aulas que abrem estão em Java → Fundamentos. Elas têm **39 etapas, 41 apresentações declaradas e 10 práticas**. São três unidades diferentes de contagem. A apresentação pode mudar o exemplo dentro da mesma etapa, e só uma transição para prática habilita edição. A disponibilidade no catálogo significa que o JSON existe. A compilação do starter é uma verificação distinta. [Catálogo](../src/main/resources/learning/lessons/catalog.json) · [Controller de Aulas](../src/main/java/com/eyecode/ui/web/WebShellLessonsController.java) · [Sessão de aula](../src/main/java/com/eyecode/lessons/session/LessonSession.java)

| Aula | Etapas / práticas | O que o aluno demonstra hoje | Revisão recomendada |
| --- | ---: | --- | --- |
| Como um programa Java funciona | 5 / 0 | Percorre o caminho de `.java` à JVM. A etapa da captura cita **Run**, que está desabilitado. | Executar um programa na abertura, introduzir compilação ao diagnosticar um erro e voltar a executar após a correção. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.how-java-works.json) |
| Seu primeiro programa Java | 6 / 2 | Depois de quatro etapas de demonstração, troca uma saudação e adiciona outra linha. O segundo starter volta a `Olá, mundo!`. | Executar no início, preservar a primeira alteração na segunda tarefa e conferir linhas observadas no console. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.first-program.json) |
| Variáveis | 3 / 3 | Declara `score`, altera o valor e imprime. É a aula com edição mais distribuída, mas o workspace inicial é reutilizado nas entradas em prática. | Fazer declaração, atualização e leitura no mesmo arquivo, carregando o trabalho já feito em cada etapa. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.variables.json) |
| Tipos Primitivos | 6 / 1 | O objetivo anuncia os oito tipos. A prática só pede `int score = 100` e o starter tem conflito entre nome de arquivo e classe. | Corrigir execução e verificação. Usar uma tarefa por contraste necessário, por exemplo `int` para contagem e `double` para medida. Deixar a tabela dos oito tipos como consulta. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.variables.int.json) |
| Strings e texto | 6 / 1 | Após cinco demonstrações, declara `char letra` e `String nome` com valores prescritos. Só `nome` aparece na saída. | Montar um crachá com inicial e nome. Fazer ambos participarem do resultado e usá-lo para comparar aspas simples, aspas duplas e concatenação. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.strings.json) |
| Operadores aritméticos | 4 / 1 | Reproduz uma expressão dada. O verificador procura cinco operadores, e a tarefa termina sem resultado observável solicitado. | Calcular grupos completos e pessoas que sobram com mais de um caso. Usar precedência em uma atividade própria. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.arithmetic.json) |
| Atribuição e atualização | 4 / 1 | Repete uma sequência de operadores e números prescritos. O verificador procura operadores no corpo de `main`. | Atualizar um saldo e prever seu valor antes e depois. Apresentar `+=` como alternativa depois do primeiro resultado correto. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.assignment.json) |
| Comparação e lógica | 5 / 1 | Pede uma condição com `nota >= 60 && ativo`. A regra aceita os dois operadores em instruções separadas. | Conferir três resultados para acesso, com nota exatamente no limite e com cadastro inativo. Usar a mesma condição para produzir a saída. [Conteúdo](../src/main/resources/learning/lessons/content/java.fundamentals.comparison.json) |

Há cinco descritores sem recurso executável. Existe ainda um texto com JSON e Markdown sobre JVM, JRE e JDK fora do catálogo. Ele pode fornecer a leitura opcional de aprofundamento da primeira aula. No roteiro, **Tipos primitivos** e **Tipos Primitivos** diferem em capitalização. A junção atual usa o título exato por tópico, portanto o roteiro pode exibir uma entrada sem disponibilidade e a aula real em outra posição. A ligação deveria usar ID. O progresso da trilha Java usa 12 entradas como denominador, apesar de só oito abrirem, e as conclusões vivem no estado da janela. A recomendação é manter o desenho do explorador e corrigir o vínculo, o denominador e a continuidade dos dados. [Catálogo](../src/main/resources/learning/lessons/catalog.json) · [Aula de JVM fora do catálogo](../src/main/resources/learning/lessons/content/java.fundamentals.jvm-jre-jdk.md) · [Roteiro e progresso](../src/main/web/src/lessons/LearnWorkspace.tsx) · [Estado de conclusão no Workspace](../src/main/web/src/workspace/Workspace.tsx)

## 2. Por que a leitura e a prática ficam distantes

**A aula teórica troca de área de trabalho.** A captura mostra uma página larga, texto concentrado no topo, quatro abas ocupando toda a largura e **Run** indisponível. O domínio de aulas impede que `THEORY` tenha workspace. No Web Shell, essa classificação seleciona uma árvore de dock sem painel inferior e oculta o editor. O artigo tem largura máxima de 760 px e o cabeçalho e o rodapé ocupam o painel inteiro. A discrepância da captura vem dessa composição. Diminuir a largura da leitura ajudaria na hierarquia visual, mas o aluno continuaria sem o arquivo e a saída que a própria aula menciona. [Modelo de conteúdo](../src/main/java/com/eyecode/lessons/content/LessonContent.java) · [Árvores do dock](../src/main/web/src/workspace/WorkspacePane.ts) · [Composição do Workspace](../src/main/web/src/workspace/Workspace.tsx) · [Estilos de Aulas](../src/main/web/src/styles/pages/learn.css)

**A programação começa tarde mesmo nas aulas práticas.** Na apresentação, o Monaco materializa ou anima o exemplo em modo somente leitura. A ação de executar depende de `PRACTICE`. Isso impede a sequência “prever → rodar → comparar” no trecho que a aula acabou de explicar. Quatro aulas com uma única prática, Strings e texto, Aritmética, Atribuição e Comparação, chegam a ela só depois de três a cinco etapas de demonstração. O recurso de animação pode destacar uma mudança curta. Ele ganha sentido quando a pessoa pode testar logo a hipótese que viu. [Controle do editor](../src/main/web/src/lessons/LessonEditorController.ts) · [Ação de execução](../src/main/web/src/workspace/Workspace.tsx) · [Contrato de apresentações](LESSON_PRESENTATION_CONTRACT.md)

**A orientação perde contexto no momento da edição.** Durante a prática, a aba Exercício renderiza o enunciado e as dicas encontradas na etapa. Blocos de explicação, exemplos e listas ficam nas abas auxiliares conforme seu tipo. Só duas das dez práticas têm uma dica de autoria e ambas são do primeiro programa. Em Aritmética e Comparação, o enunciado descreve o código a digitar sem explicar o efeito que o aluno deve procurar na saída. Um enunciado curto com resultado esperado, uma linha em foco e uma dica específica resolveria parte da confusão com os componentes atuais. [Painel da aula](../src/main/web/src/lessons/LearningPanel.tsx) · [Recursos publicados](../src/main/resources/learning/lessons/content)

**O exercício pode começar com um arquivo diferente do que as instruções pressupõem.** O backend constrói a workspace a partir da primeira prática da aula. A sessão devolve a prática atual, mas o controller Web entra em prática usando o starter do arquivo que a workspace registrou na abertura. Em Variáveis, as práticas seguintes declaram starters com `score = 10` e `score = 25`. A entrada no modo de edição pode reaplicar o primeiro arquivo, vazio no corpo de `main`, mesmo depois de uma alteração do aluno. No primeiro programa, os dois starters fornecem `Olá, mundo!`. A segunda verificação espera `Olá, EyeCode!` na primeira linha e a nova frase na segunda. A ação intuitiva de apenas adicionar a linha ao starter falha. [Workspace derivada do conteúdo](../src/main/java/com/eyecode/lessons/content/LessonContent.java) · [Entrada em prática](../src/main/web/src/lessons/LessonEditorController.ts) · [Enunciados e starters](../src/main/resources/learning/lessons/content/java.fundamentals.first-program.json)

**Executar e verificar têm significados diferentes.** Executar materializa os arquivos atuais, chama `javac` e roda a classe de entrada. Verificar envia o texto do arquivo ativo ao `PracticeValidator`, que escolhe uma regra por ID e examina a árvore sintática. Os retornos `SUCCESS` abaixo são resultados do verificador. As evidências de saída exigem o processo Java. [Execução das aulas](../src/main/java/com/eyecode/runtime/LessonExecutionResolver.java) · [Verificação](../src/main/java/com/eyecode/lessons/practice/PracticeValidator.java) · [Caminhos no Web Shell](../src/main/web/src/workspace/Workspace.tsx)

| Caso reproduzido com o conteúdo publicado | Resultado atual | O que demonstra |
| --- | --- | --- |
| Compilar `TiposPrimitivos.java` tal como veio no starter | `javac` recusa `public class Main` nesse arquivo | A aula começa com um erro que o aluno não causou. |
| Declarar `int score = 100` em `TiposPrimitivos.main` e repetir em `Main.main` | `INVALID_CONTEXT` para a classe de entrada fornecida. `SUCCESS` com `Main` | O caminho para rodar e a exigência do verificador estão desencontrados. |
| Aritmética com `int resultado = 40 + 8 - 3 * 4 / 2 % 3` | `SUCCESS` | A presença dos operadores basta, mesmo com outro cálculo e outro nome. |
| Comparação com `1 >= 2` em uma declaração e `true && false` em outra | `SUCCESS` | Operadores presentes em pontos separados aprovam a tarefa que pede uma condição combinada. |
| Atualizar outra variável com os mesmos operadores e outros valores | `SUCCESS` | A sequência e os resultados anunciados no feedback ficam sem comprovação. |
| Guardar a saudação correta numa `String` e imprimi-la | `MISSING_OUTPUT` | O verificador exige um literal dentro da chamada. A saída visível pode ser igual. |
| Colocar o `println` literal esperado num ramo que nunca executa | `SUCCESS` | A chamada consta na árvore. A mensagem jamais vai ao console. |
| Acrescentar a segunda linha à saudação presente no starter | `WRONG_OUTPUT` | A tarefa depende de um estado anterior que o starter deixou de carregar. |

O console, os diagnósticos que levam à linha e a captura de variáveis já dão uma base para ensinar com o código em execução. A captura de variáveis descreve o estado observado ao entrar na linha, antes de executá-la, ou uma amostra quando a execução continua. A aula deve dizer qual ponto observar. Hoje, a resposta de verificação checa se o texto mudou **durante** a solicitação, mas o êxito registrado na sessão pode continuar após edições **posteriores**. Vincular o resultado à versão executada evita que um sinal de acerto antigo pareça avaliar código novo. [Painel de contexto](../src/main/web/src/lessons/LearnContextPanel.tsx) · [Serviço de captura](../src/main/java/com/eyecode/runtime/LessonTraceService.java) · [Sessão no Web Shell](../src/main/web/src/workspace/Workspace.tsx)

## 3. Fonte de estudo e regra editorial

| Decisão de conteúdo | Fonte de trabalho | Uso no EyeCode |
| --- | --- | --- |
| Explicar Java para quem está começando | Dev.java, trilhas de primeiros passos e fundamentos | Selecionar a ordem em que o aluno usa conceito e ferramenta. Escrever exemplos próprios em português. [Primeiro programa](https://dev.java/learn/first-steps/first-java-code/) · [Fundamentos](https://dev.java/learn/language/constructs/) |
| Conferir regras da linguagem | JLS da versão ensinada | Fazer revisão de precisão sobre `main`, tipos, conversões, operadores, concatenação e precedência. A especificação fica na referência da aula, disponível para quem quiser aprofundar. [Execução §12.1](https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.1) · [Tipos §4](https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html) · [Expressões §15](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html) |
| Conferir bibliotecas e ferramentas | Java SE API e manuais do JDK da mesma versão | Explicar o que `println` faz, o que é uma `String` e onde a compilação termina. Manter a referência exata junto ao conceito. [PrintStream](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/PrintStream.html) · [String](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html) · [javac](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html) · [java](https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html) |
| Organizar a sessão de programação | PRIMM, de Sentance, Waite e Kallia | Preparar um exemplo que se possa prever, executar e investigar antes de mudar e criar. O estudo acompanhou 493 alunos de 11 a 14 anos em 13 escolas e relatou desempenho melhor no pós-teste em relação ao grupo de comparação. Para o público do EyeCode, é uma hipótese a testar nos pilotos. [Estudo PRIMM](https://eprints.gla.ac.uk/229013/) |
| Explicar um exemplo e orientar uma tentativa | Exemplos com subobjetivos e a revisão de feedback formativo | Dar nome ao propósito de cada trecho, como “calcular grupos completos”. Na devolutiva, mostrar o que ocorreu, o que se esperava e uma próxima ação pequena. Reduzir as pistas quando o aluno resolver uma variação. [Margulieux, Catrambone e Guzdial](https://doi.org/10.1080/08993408.2016.1144429) · [Shute](https://doi.org/10.3102/0034654307313795) |

**Versão editorial inicial proposta** · Java SE 21, com a forma clássica de `main` e exemplos compilados em revisão com `javac --release 21`. O build mira 21 e o launcher desktop prefere o Temurin 25 disponibilizado no pacote. O compilador das aulas usa o JDK resolvido na máquina e hoje não passa `--release`. A etiqueta `Java 21` no rodapé é um valor padrão da interface. Fixar o alvo dos exemplos mantém as fontes e as demonstrações coerentes com a trilha atual. A forma de `main` foi ampliada em Java SE 25 e pode entrar na trilha quando essa versão for a base curricular. [Build](../pom.xml) · [Launcher desktop](../src/main/web/electron/backendLaunch.js) · [Compilação de aulas](../src/main/java/com/eyecode/runtime/LessonExecutionResolver.java) · [Barra de status](../src/main/web/src/workspace/StatusBar.tsx) · [JLS 25 §12.1.4](https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html#jls-12.1.4)

Cada aula deve guardar tópico, versão Java, referência primária e seção específica usada na revisão. O autor explica o conceito em português e cria os próprios exemplos. O aluno vê **Referência** quando precisa aprofundar. A Documentação do EyeCode já tem páginas de variáveis e `String` com fontes oficiais. Elas são conteúdo de consulta ligado à tarefa. [Variáveis em Java](../src/main/resources/documentation/content/java/jdk/fundamentos/variables.md) · [Referência de String](../src/main/resources/documentation/content/java/jdk/java.lang/string.md)

## 4. Como uma aula funciona na IDE

| Momento | O que a pessoa faz | O que a IDE mostra |
| --- | --- | --- |
| **Prever** | Lê um programa pequeno e responde mentalmente ou escolhe o que espera ver. | Um arquivo pronto e uma pergunta concreta, por exemplo “O que é impresso quando o total vale 10?”. |
| **Executar** | Usa **Executar** para observar o resultado. | Saída real ou problema real do compilador. A previsão continua visível para comparação. |
| **Investigar** | Localiza a linha que explica o resultado. | Uma anotação ancorada no código. Para variáveis, o passo exato a observar e quando ele foi capturado. |
| **Modificar** | Faz uma mudança pequena e roda de novo. | Enunciado com efeito esperado e uma dica opcional que aponta a região do código. |
| **Fazer** | Resolve uma situação parecida com menos orientação. | Um caso novo e critério claro de sucesso. Uma pergunta curta de explicação pode fechar a etapa. |

Os cinco momentos podem ocorrer em duas ou três etapas da interface. Um conceito simples pode exigir só uma previsão e uma edição. O objetivo da aula especifica o que a pessoa fará e como reconhecerá o resultado, como “atualizar uma variável e mostrar o novo valor”. Um exemplo começa resolvido. O seguinte mantém a parte conhecida e deixa uma decisão para o aluno. A última tarefa muda os dados ou a situação para verificar se a regra foi compreendida. [PRIMM](https://eprints.gla.ac.uk/229013/) · [Exemplos com subobjetivos](https://doi.org/10.1080/08993408.2016.1144429)

### Disposição dos painéis

```text
┌ Trilhas e arquivos ───┬ Main.java ──────────────────┬ Aula ─────────────────────┐
│ Fundamentos          │ public class Main { … }     │ O que você vai mudar     │
│   Aula atual         │ Linha em foco               │ O que deve acontecer     │
│   Main.java          │                              │ Dica · Conceito · Exemplo │
├──────────────────────┴──────────────────────────────┴──────────────────────────┤
│ Saída / Problemas / Variáveis    Resultado observado · Linha · Próxima tentativa │
└────────────────────────────────────────────────────────────────────────────────┘
```

- **Um dock para a aula guiada.** O explorador atual continua sendo a navegação. O editor e o painel inferior aparecem desde a primeira etapa com um programa. Num exemplo protegido, **Executar** pode estar disponível enquanto a edição fica bloqueada. Ao iniciar a tarefa, a IDE libera a região editável e preserva o arquivo.
- **A teoria necessária fica ao lado da ação.** O painel direito começa com o objetivo, o que mudar e como saber que deu certo. A explicação curta fica perto da linha ou do resultado que ela explica. Texto longo, tabelas de referência e leituras extras podem abrir na Documentação ou em uma leitura ampliada com retorno ao mesmo código.
- **O dock se adapta à janela.** Em telas estreitas, recolher ou alternar o painel de leitura libera espaço para o código. O editor e a saída mantêm as ações essenciais acessíveis. Em telas largas, a coluna de leitura tem largura de leitura confortável e o restante da área tem função.
- **Ações seguem a capacidade da etapa.** `Executar exemplo`, `Editar` e `Continuar` dependem da atividade real. Quando o critério é comportamental, `Executar` pode atualizar a saída e o resultado da verificação da mesma tentativa. Uma checagem estrutural isolada deve dizer o que checou, como “Declaração encontrada”. O aluno pode voltar ao enunciado com o rascunho preservado.

### Critério de sucesso e feedback

1. **Compilar.** Se falhar, indicar a linha e uma próxima ação. Um erro real do compilador tem prioridade sobre uma hipótese pedagógica.
2. **Executar.** Mostrar o resultado observado e distinguir erro de execução de resultado inesperado. A saída do exercício fica visível ao lado do esperado.
3. **Conferir a tarefa.** Usar dois ou mais casos quando o objetivo for produzir um comportamento que generaliza. Comparar saída ou valores conforme o enunciado. Fixar nomes, textos ou operadores somente quando fizerem parte do contrato explicado.
4. **Verificar a construção quando ela for o objetivo.** A estrutura é útil para confirmar que a pessoa praticou declaração, atualização ou condição. Confira a construção no ponto em que produz o resultado pedido. A presença de um token em qualquer ponto de `main` é um sinal fraco.
5. **Respeitar a versão da tentativa.** Guardar o rascunho por aula, etapa e arquivo. Registrar verificação, saída e captura com a versão executada. Após editar, identificar o resultado anterior e permitir executar a nova tentativa. Ao avançar, declarar se a próxima ação continua o arquivo atual ou abre outra atividade com starter próprio.

Uma devolutiva para a tarefa de divisão inteira seria “Para 17 pessoas em grupos de 5, o programa mostrou 3 grupos e 0 sobras. Sobram 2 pessoas. Revise como você calculou o restante.” Uma segunda dica pode nomear `%` quando houver necessidade. O feedback serve à próxima tentativa e conserva espaço para que a pessoa faça a correção. [Devolutiva formativa](https://doi.org/10.3102/0034654307313795) · [Divisão e resto na JLS](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.17.2)


## 5. Três modelos de aula-piloto

Os modelos abaixo usam apenas código Java 21 e as operações que a pessoa já encontrou na sequência de Fundamentos. São roteiros de autoria para o piloto. Os casos adicionais podem começar como execuções guiadas com valores editáveis. A comparação automática dos casos é trabalho de implementação.

### Piloto A · Ler, executar e depurar — Como Java roda

**Objetivo** · Executar um programa pequeno e explicar, a partir da saída, a diferença entre compilar e rodar.

O editor abre com este arquivo pronto para executar. O painel pergunta qual texto deve aparecer no console.

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("Olá, mundo!");
    }
}
```

1. **Observe.** Execute e compare a previsão com o console. Destaque a linha de `println` e explique que as ferramentas Java preparam o código antes de o programa rodar.
2. **Depure.** Retire o ponto e vírgula dessa linha e execute de novo. A aba Problemas deve apontar o erro real e levar o aluno até ele. Ao restaurar o ponto e vírgula, execute novamente. A saída anterior fica identificada como da tentativa anterior.
3. **Faça uma versão sua.** Troque a primeira mensagem por `Bem-vindo!` e acrescente uma segunda linha com a mensagem que quiser. Peça que a pessoa aponte a instrução que explica a nova linha.

O primeiro resultado esperado é `Olá, mundo!`. Para a versão final, a compilação e a execução precisam ocorrer com sucesso. A primeira linha é `Bem-vindo!` e a segunda contém uma mensagem escolhida pelo aluno. O critério observa a saída e aceita uma solução que usa uma variável. O painel pode oferecer o significado de `Main`, `main` e `println` sob demanda. [Primeiros passos no Dev.java](https://dev.java/learn/first-steps/first-java-code/) · [Execução na JLS](https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.1) · [PrintStream.println](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/PrintStream.html)

### Piloto B · Modificar com orientação — Variáveis e atualização

**Objetivo** · Atualizar um valor guardado e observar o novo valor no mesmo programa.

O corpo de `main` vem assim.

```java
int saldo = 10;
int recebidos = 15;
System.out.println(saldo);
```

1. **Preveja e execute.** O console mostra `10`. Peça que a pessoa aponte de onde veio esse número.
2. **Mude o estado.** “Some os recebidos ao saldo antes da impressão. Com 10 e 15, o novo saldo mostrado deve ser 25.” Uma pista inicial marca o trecho entre as declarações e o `println`. Outra lembra que uma atribuição pode ler o valor anterior da própria variável.
3. **Confira em outros casos.** Troque os dados e execute a mesma solução. Na aba Variáveis, observe `saldo` ao chegar à linha do `println`, depois da atribuição. Mostre `+=` como uma forma mais curta após a primeira tentativa correta.

| Saldo inicial | Recebidos | Saída esperada |
| ---: | ---: | ---: |
| 10 | 15 | 25 |
| 10 | 0 | 10 |
| 4 | 7 | 11 |

O objetivo exige que a variável seja atualizada. `saldo = saldo + recebidos` e `saldo += recebidos` demonstram a mesma operação nesses casos. `System.out.println(saldo + recebidos)` produz a saída esperada, mas conserva o estado anterior. Quando a estrutura também for conferida, o feedback explica essa diferença e aponta a próxima ação. A solução e os dados já editados acompanham o aluno nas etapas seguintes. [Variáveis na JLS](https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.12) · [Atribuições na JLS](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.26)

### Piloto C · Resolver uma variação — Quociente e resto

**Objetivo** · Usar divisão inteira e resto para determinar quantos grupos podem ser formados e quantas pessoas ficam de fora.

O programa precisa organizar participantes em grupos de tamanho fixo. As duas primeiras linhas são os dados do caso. Cada resultado deve aparecer numa linha, primeiro o número de grupos e depois as sobras. O corpo inicial de `main` compila e imprime dois zeros, facilitando comparar antes e depois.

```java
int participantes = 17;
int tamanhoDoGrupo = 5;
int gruposCompletos = 0;
int sobram = 0;
System.out.println(gruposCompletos);
System.out.println(sobram);
```

1. **Investigue um caso resolvido.** Mostre 12 participantes em grupos de 4. Peça ao aluno que explique por que aparecem 3 grupos e 0 sobras.
2. **Resolva o caso novo.** Para 17 e 5, substituir os dois zeros por cálculos a partir dos dados. A primeira dica relaciona grupos completos a uma divisão entre inteiros. A segunda associa resto à quantidade que não completou um grupo.
3. **Cheque uma situação limite.** Para 3 e 5, nenhum grupo completo é possível. Pergunte qual dos dois resultados se altera e por quê.

| Participantes | Tamanho do grupo | Grupos | Sobras |
| ---: | ---: | ---: | ---: |
| 17 | 5 | 3 | 2 |
| 20 | 5 | 4 | 0 |
| 3 | 5 | 0 | 3 |

Os casos usam contagens não negativas e tamanho de grupo positivo. A revisão confirma que os cálculos usam os dados do caso e que produziram as duas linhas esperadas. Caso a edição ensine especificamente `/` e `%`, eles devem participar dos cálculos avaliados. A regra de divisão inteira é truncar em direção a zero. O caso com sobra dá significado para os dois resultados. A tarefa termina com “Por que o quociente de 17 por 5 é 3 nesse programa?”. [Operadores na JLS](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.17) · [Operadores no Dev.java](https://dev.java/learn/language-basics/using-operators/)

## 6. Ficha de autoria para uma etapa

| Campo | O que deve estar definido |
| --- | --- |
| Aprendizagem | Uma frase com ação observável e pré-requisitos. Exemplo “calcular grupos completos e sobras usando dois inteiros”. |
| Situação | O que o programa deve fazer, quais são os dados e por que a tarefa precisa do conceito. |
| Starter | Arquivo, classe de entrada, trecho editável e saída que ele dá no início. Quando continuar a etapa anterior, indicar qual código deve ser preservado. |
| Pergunta | Algo que o aluno possa prever ou explicar olhando para o código e para o resultado. |
| Enunciado | O que pode mudar, a saída ou estado esperado e as restrições que realmente ensinam o conceito. |
| Verificação | Caso visível, variação e caso limite quando fizer sentido. Uma solução alternativa aceita e um caso que parece certo e deve falhar. |
| Feedback | Para cada erro comum, descrever a diferença observada e a próxima tentativa. Uma pista aponta o trecho e outra relembra a regra. |
| Fonte | Versão Java, seção da documentação usada e referência contextual que a IDE pode abrir. |
| Revisão | Rodar starter e solução no perfil da aula. Checar retorno de etapa, retomada de rascunho e leitura com o dock em tamanho reduzido. |

Uma aula de treino de sintaxe pode pedir um nome e um tipo específicos, com feedback estrutural correspondente. Uma aula de resolução mede o efeito do código. Uma leitura longa pode ficar na Documentação e abrir a partir de um ponto concreto do exercício. Ao final de Fundamentos, um desafio pequeno oferece uma situação nova que combina as habilidades sem repetir os passos guiados.

## 7. Ordem de implementação e critérios do piloto

| Prioridade | Entrega | Como conferir |
| --- | --- | --- |
| **P0 · Retirar bloqueios** | Alinhar o arquivo, a classe de entrada e a regra de Tipos Primitivos. Carregar o starter correto ou continuar o rascunho em Primeiro programa e Variáveis. Ajustar os retornos que atribuem acerto só pela presença de operadores. | Rodar cada starter publicado. Provar que a solução descrita executa e é aceita. Repetir os contraexemplos da auditoria e exigir um retorno que corresponda ao que o exercício checou. |
| **P1 · Fazer uma aula integrada** | Implementar o piloto A no dock de Aulas, com exemplo executável, edição e diagnóstico. Reutilizar editor, execução, console e painel de aula existentes. | A pessoa executa na abertura, localiza o erro induzido, corrige, reexecuta e observa a nova saída na mesma aula. O arquivo permanece ao mudar de etapa ou abrir uma referência. |
| **P1 · Avaliar comportamento** | Levar Variáveis e Aritmética aos modelos B e C. Relacionar o retorno à versão do código e acrescentar casos públicos. Estruturar regras por objetivo à medida que os pilotos pedirem. | Uma solução alternativa válida passa. Uma resposta fixa que só funciona no primeiro caso falha no seguinte com esperado e observado. O resultado de código anterior fica identificado após edição. |
| **P2 · Revisar a trilha publicada** | Aplicar a ficha às oito aulas. Mover aprofundamentos para referências contextuais. Vincular itens do roteiro por ID e considerar as aulas disponíveis no progresso. | Todo recurso publicado tem fonte, starter válido, tarefa observável e uma sequência compatível com o conhecimento prévio. O progresso pode ser concluído com o que está disponível e retomado com o trabalho do aluno. |

Para o piloto, observar pessoas que têm pouca experiência em Java usando a versão atual e o roteiro integrado. Registrar o tempo até a primeira execução, o tempo até a primeira alteração útil, o ponto em que pedem ajuda, o que fazem após um erro e se resolvem um caso novo sem o mesmo texto de instrução. Pedir que expliquem o resultado em uma frase no fim. Uma pequena rodada serve para localizar confusões e comparar o fluxo. Quantidade de cliques em **Próximo** e quantidade de respostas “corretas” isoladas dizem pouco sobre conseguir programar.

Na revisão visual, usar pelo menos uma janela comum de notebook, uma larga e um dock estreito por redimensionamento. Em cada caso, confirmar que a linha em foco, a tarefa e o resultado têm hierarquia clara, que a rolagem fica no painel adequado e que recolher a leitura mantém o código aberto. Medir o tempo de execução do exemplo na primeira abertura e na repetição antes de disparar verificações extras. A instrumentação de variáveis vale quando ajuda a explicar a etapa e pode ser sob demanda.

## Como a auditoria foi feita

O inventário cruza descritores do catálogo com os JSONs publicados. Os totais excluem os passos do texto de JVM que não está no catálogo. A interface foi avaliada pela captura fornecida e pelo código atual do React e do dock. Os casos da tabela de verificação foram reproduzidos com o `PracticeValidator` e os recursos reais. O starter de Tipos Primitivos foi compilado à parte com `javac --release 21`. Usei o mesmo alvo para compilar e rodar os starters e as soluções de referência dos três pilotos, incluindo as variações das tabelas. Os roteiros são propostas e a experiência com aprendizes faz parte da próxima etapa. [Recursos](../src/main/resources/learning/lessons) · [Validador](../src/main/java/com/eyecode/lessons/practice/PracticeValidator.java) · [Arquitetura](ARCHITECTURE.md)
