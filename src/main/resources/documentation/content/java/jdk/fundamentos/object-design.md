---
id: java/jdk/fundamentos/object-design
title: Design orientado a objetos
summary: Modele responsabilidades, preserve invariantes e combine objetos que colaboram por contratos.
level: beginner
duration: 12
officialDocs:
  label: Classes na especificação do Java
  url: https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html
related:
  - java/jdk/fundamentos/classes
  - java/jdk/fundamentos/interfaces
  - java/jdk/fundamentos/dependency-rule
---

> [!INFO] Comece pelo trabalho que os objetos precisam realizar. Escolha quem conhece cada regra, quem guarda o estado e quais mensagens os colaboradores precisam trocar.

## Responsabilidades e colaboração

Em `Object Design`, Rebecca Wirfs-Brock e Alan McKean organizam o projeto em torno de papéis, responsabilidades e colaborações. Em um empréstimo, a ferramenta pode decidir se está disponível e mudar seu próprio estado. O atendimento coordena a operação. Um apresentador transforma o resultado em mensagem.

Coesão é a proximidade entre tarefas ligadas à mesma responsabilidade. Acoplamento é o quanto uma parte precisa conhecer das outras. Quando várias partes leem e alteram diretamente a disponibilidade, uma mudança de regra pode alcançar todas elas. Uma operação de empréstimo no objeto concentra essa decisão.

## Encapsulamento e invariantes

Uma invariante vale em todo estado válido do objeto. Neste exemplo, a cota restante é sempre maior ou igual a zero. O construtor estabelece a regra e a operação de consumo a preserva.

```java
final class CotaDeUso {
    private int restante;

    CotaDeUso(int restante) {
        if (restante < 0) throw new IllegalArgumentException("Cota negativa");
        this.restante = restante;
    }

    boolean consumir() {
        if (restante == 0) return false;
        restante--;
        return true;
    }

    int restante() {
        return restante;
    }
}
```

`private` controla o acesso ao campo. A validação preserva a invariante. A leitura da cota oferece a informação necessária ao consumidor.

## Contratos e substituição

Uma interface declara operações e tipos. O contrato comportamental também explica as condições de entrada, o resultado e os efeitos que o chamador pode esperar. Uma política de prazo pode aceitar receber qualquer inteiro e garantir recusa para durações abaixo de um dia. Seus limites concretos podem variar dentro do contrato comum.

A substituibilidade estudada por Barbara Liskov e Jeannette Wing pede que as propriedades prometidas pelo supertipo continuem válidas para os subtipos. Teste a mesma garantia com cada implementação. A capacidade de atribuir um objeto a uma variável do supertipo é conferida pelo compilador. A preservação da regra depende do comportamento da implementação.

## Composição e herança

Um objeto compõe comportamento ao guardar colaboradores e delegar operações a eles. Um balcão pode receber uma política no construtor. A mesma classe trabalha com outra política quando a configuração muda. Gamma, Helm, Johnson e Vlissides apresentam essa preferência por composição em `Design Patterns`.

A herança é útil quando existe uma relação de subtipo com garantias estáveis. Por exemplo, uma etiqueta de kit pode acrescentar um prefixo e preservar a garantia de que o texto termina com o código. Teste o subtipo através das chamadas que um cliente do supertipo realmente faz.

## Refatoração e arquitetura

Refatorar, no sentido de Martin Fowler, reorganiza a estrutura interna preservando o comportamento observável. Registre casos de aprovação e recusa antes da mudança e execute as mesmas verificações depois.

O design dos objetos ajuda a organizar o comportamento dentro de um módulo. A arquitetura também decide como módulos, políticas e detalhes de infraestrutura se relacionam. Consulte o artigo de fronteiras para seguir a direção das dependências em uma aplicação Java.

## Leituras

- Rebecca Wirfs-Brock e Alan McKean. *Object Design: Roles, Responsibilities, and Collaborations*. Addison-Wesley, ISBN 9780201379433. [Registro do livro](https://openlibrary.org/isbn/9780201379433)
- Erich Gamma, Richard Helm, Ralph Johnson e John Vlissides. *Design Patterns: Elements of Reusable Object-Oriented Software*. Addison-Wesley, ISBN 9780201633610. [Registro do livro](https://openlibrary.org/isbn/9780201633610)
- Barbara Liskov e Jeannette Wing. *A Behavioral Notion of Subtyping*. ACM Transactions on Programming Languages and Systems, 1994. [Artigo](https://doi.org/10.1145/197320.197383)
- Martin Fowler. *Refactoring: Improving the Design of Existing Code*. 2ª ed., Addison-Wesley, ISBN 9780134757599. [Página do autor](https://martinfowler.com/books/refactoring.html)
