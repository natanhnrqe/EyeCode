---
id: java/jdk/fundamentos/dependency-rule
title: Fronteiras e regra de dependência
summary: Separe regras, casos de uso e adaptadores e siga as dependências do código através das fronteiras.
level: intermediate
duration: 11
officialDocs:
  label: The Clean Architecture, ensaio de Robert C. Martin
  url: https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
related:
  - java/jdk/fundamentos/object-design
  - java/jdk/fundamentos/interfaces
---

> [!INFO] A Regra de Dependência de Arquitetura Limpa orienta as referências do código para as políticas internas. Um caso de uso que precisa registrar um resultado pode chamar uma interface definida do seu lado da fronteira. O adaptador externo implementa essa interface.

## Separe as decisões

Na oficina, três papéis mudam por razões distintas.

| Papel | Decisão |
|-------|---------|
| Ferramenta | Sabe se está disponível e realiza a transição para emprestada |
| Caso de uso | Valida a duração, pede o empréstimo e solicita o registro da operação aprovada |
| Adaptador de registro | Escolhe como guardar o código e os dias recebidos |

O código de composição, como o programa `Main`, escolhe o adaptador e o entrega ao caso de uso. O contrato de registro usa os dados necessários para a operação da oficina.

## Leia a direção no código

No exemplo das aulas, `SolicitarEmprestimo` e `RegistroEmprestimos` ficam em `oficina.aplicacao`. `RegistroEmMemoria` fica em `oficina.adaptadores` e importa a interface da aplicação.

```text
Referências entre pacotes
oficina.adaptadores → oficina.aplicacao → oficina.dominio

Chamada de registro em execução
SolicitarEmprestimo → RegistroEmprestimos → instância de RegistroEmMemoria
```

O caso de uso referencia o tipo da interface em seu código. Durante a execução, o método desse contrato é realizado pelo objeto que `Main` entregou no construtor. Compare imports e tipos declarados para verificar a direção da dependência.

## Escolha uma fronteira que mereça existir

Uma fronteira de registro é útil quando o mecanismo pode variar ou quando o caso de uso precisa rodar em um teste isolado. Um adaptador em memória torna observável a chamada feita pelo fluxo. O mesmo caso de uso pode trabalhar com um adaptador que produz comprovantes.

Uma forma de testar a direção é compilar os arquivos de domínio e aplicação em um contexto que oferece apenas essas classes. Rode também testes de comportamento com dois registros diferentes. O primeiro teste verifica dependências de código. O segundo verifica a colaboração em execução.

## Leituras

- Robert C. Martin. *Arquitetura Limpa* (*Clean Architecture: A Craftsman's Guide to Software Structure and Design*). Pearson, ISBN 9780134494326. [Registro do livro](https://openlibrary.org/isbn/9780134494326)
- Robert C. Martin. *The Clean Architecture*. Ensaio com a Regra de Dependência e o exemplo de atravessar fronteiras por uma interface. [Ensaio do autor](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
- Martin Fowler. *Refactoring: Improving the Design of Existing Code*. 2ª ed., Addison-Wesley, ISBN 9780134757599. [Página do autor](https://martinfowler.com/books/refactoring.html)
