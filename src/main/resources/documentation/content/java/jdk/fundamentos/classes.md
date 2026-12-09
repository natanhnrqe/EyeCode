---
id: java/jdk/fundamentos/classes
title: Classes e Objetos
summary: Classes, instâncias, construtores e as responsabilidades que cada objeto realiza em Java.
level: beginner
duration: 10
officialDocs:
  label: JLS §8 — Classes
  url: https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html
related:
  - java/jdk/fundamentos/variables
  - java/jdk/java.lang/string
  - java/jdk/fundamentos/object-design
---

> [!INFO] Uma classe define estado e operações de suas instâncias. Cada objeto tem identidade própria. Você pode chamar suas operações por meio de uma referência.

## Por que existe

Agrupe estado e operações quando eles servem à mesma responsabilidade. Um objeto pode aplicar regras sobre os valores que guarda. Vários objetos da mesma classe usam a mesma definição de operações e mantêm seus próprios campos de instância.

## Anatomia da sintaxe

```java
public class Pessoa {
    // atributos — o estado de cada objeto
    String nome;
    int idade;

    // método — o comportamento
    void seApresentar() {
        System.out.println("Oi, sou " + nome);
    }
}
```

Criando e usando um objeto:

```java
Pessoa ana = new Pessoa();   // 1) criar (instanciar)
ana.nome = "Ana";            // 2) guardar estado
ana.seApresentar();          // 3) usar comportamento
// Saída: Oi, sou Ana
```

## Como funciona

`new Pessoa()` cria uma instância. Os campos recebem seus valores padrão antes da inicialização e da execução do construtor. Ao concluir, a expressão devolve uma referência para o objeto.

`Pessoa b = a;` copia a referência guardada em `a`. Se ela aponta para um objeto, `b` passa a referenciar a mesma instância.

O construtor participa da criação e pode exigir o estado inicial:

```java
public class Pessoa {
    String nome;
    int idade;

    public Pessoa(String nome, int idade) {
        this.nome = nome;   // "this" = o objeto que está sendo criado
        this.idade = idade;
    }
}

Pessoa ana = new Pessoa("Ana", 28);   // obrigatório passar os dois valores
```

## Exemplos

Classe completa com estado, comportamento e encapsulamento:

```java
public class Conta {
    private double saldo;                    // só a própria classe mexe

    public void depositar(double valor) {    // controla a regra de negócio
        if (valor > 0) saldo += valor;
    }

    public double getSaldo() {               // leitura controlada
        return saldo;
    }
}

Conta conta = new Conta();
conta.depositar(100.0);
System.out.println(conta.getSaldo());   // Saída: 100.0
```

Várias instâncias, estados independentes:

```java
Pessoa a = new Pessoa("Ana", 28);
Pessoa b = new Pessoa("Bia", 31);
// a.nome é "Ana", b.nome é "Bia" — mesmo projeto, estados diferentes
```

## Armadilhas comuns

> [!WARNING] Uma variável local declarada com `Pessoa p;` precisa receber um valor antes do uso. Se você atribuir `null` a `p`, acessar `p.nome` lança `NullPointerException`.

**Esquecer `static` e tentar usar sem instanciar:**

```java
class Util {
    static int dobro(int x) { return x * 2; }   // método de classe
}
Util.dobro(4);            // ok, sem objeto
new Util().dobro(4);      // também ok, mas desnecessário
```

Métodos sem `static` pertencem a **objetos**: precisam de `new Util().metodo()` ou de um objeto já criado.

**Comparar objetos com `==`:**

```java
String a = new String("oi");
String b = new String("oi");
a == b;              // false — são dois objetos diferentes na memória
a.equals(b);         // true — conteúdo igual (use este!)
```

## Profundidade

**`static` vs instância:** membros `static` pertencem à **classe** (existe um só, carregado junto com a classe); membros de instância pertencem a **cada objeto** (um por objeto). Campos `static final` em caixa alta são a convenção de constantes.

**Encapsulamento.** `private` restringe o acesso. O construtor estabelece as regras de estado e as operações precisam preservá-las ao mudar os campos.

**Herança (`extends`):** uma classe pode herdar atributos e métodos de outra. `class Gato extends Animal` é um `Animal` — polimorfismo permite tratar Gato como Animal e chamar métodos sobrescritos (`@Override`). Regra Liskov: subtipo deve substituir supertipo sem quebrar o comportamento esperado.

**Argumentos por valor (JLS §15.12.4.5).** O parâmetro recebe uma cópia do valor do argumento. Para um argumento de tipo de referência, a cópia ainda pode apontar para o mesmo objeto. Uma operação nesse objeto pode alterar seu estado.

**Métodos `equals` e `hashCode`.** Defina os dois juntos quando o tipo oferece igualdade por valor. Objetos iguais precisam ter o mesmo hash. Preserve os valores usados na igualdade enquanto o objeto servir de chave.

**Records (Java 16+).** `record Ponto(int x, int y)` declara componentes finais com acessores como `x()` e métodos `equals`, `hashCode` e `toString`. Componentes de referência ainda podem apontar para objetos mutáveis.
