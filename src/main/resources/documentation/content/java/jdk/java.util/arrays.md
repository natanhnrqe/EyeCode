---
id: java/jdk/java.util/arrays
title: Arrays
type: api
summary: Utilitários de array do Java, com sort, binarySearch, copyOf, asList e stream, e as armadilhas de array ordenado e de view fixa.
level: beginner
duration: 7
officialDocs:
  label: API java.util.Arrays
  url: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html
related:
  - java/jdk/fundamentos/arrays
  - java/jdk/java.util/list
  - java/jdk/java.util/objects
  - java/jdk/java.util/stream
---

> [!INFO] `java.util.Arrays` reúne métodos estáticos para ordenar, buscar, copiar e comparar arrays. `sort` e `fill` alteram o array recebido. `copyOf` cria outro array.

## Visão geral

Array é rápido e de tamanho fixo; `Arrays` é o kit que falta para não reimplementar busca e cópia. Pense nele como o `Collections`, só que para `T[]` e arrays primitivos (`int[]`, `double[]`...).

```java
int[] nums = {5, 3, 9};
Arrays.sort(nums);                                  // {3, 5, 9} — in place
List<String> l = Arrays.asList("a", "b");           // view de tamanho fixo
Stream<Integer> s = Arrays.stream(new Integer[]{1, 2});  // Stream<Integer>
```

Os tipos primitivos têm sobrecargas próprias, como `sort(int[])` e `binarySearch(int[], int)`.

## Assinaturas

| Método | Retorna | O que faz |
|--------|---------|-----------|
| `sort(T[])` / `sort(int[])` | `void` | ordena no lugar (ordem natural) |
| `sort(T[], Comparator)` | `void` | ordena no lugar com comparador |
| `binarySearch(T[], T chave)` | `int` | índice da chave ou `-(ponto de inserção)-1` |
| `asList(T...)` | `List<T>` | view da lista sobre o array |
| `copyOf(T[], int novoTamanho)` | `T[]` | cópia (com novo tamanho) |
| `copyOfRange(T[], int de, int ate)` | `T[]` | cópia de um intervalo |
| `fill(T[], T valor)` | `void` | preenche tudo com o valor |
| `setAll(T[], IntFunction)` | `void` | preenche pela função do índice |
| `equals(T[], T[])` | `boolean` | comparação por elemento |
| `deepEquals(Object[], Object[])` | `boolean` | compara aprofundando arrays aninhados |
| `mismatch(T[], T[])` (Java 9) | `int` | primeira posição diferente ou `-1` |
| `hashCode(T[])` | `int` | hash dos elementos |
| `toString(T[])` | `String` | texto `[a, b, c]` |
| `stream(T[])` / `stream(int[])` | `Stream` / `IntStream` | stream sobre os elementos |

## Ordenar e buscar

```java
int[] nums = {5, 3, 9, 1};
Arrays.sort(nums);
System.out.println(Arrays.toString(nums));        // [1, 3, 5, 9]
System.out.println(Arrays.binarySearch(nums, 5)); // 2 (índice real)
System.out.println(Arrays.binarySearch(nums, 4)); // -3 — não achou: -(ponto de inserção)-1

List<String> times = new ArrayList<>(List.of("Fla", "Atl", "Bah"));
times.sort(Comparator.naturalOrder());
System.out.println(times);                        // [Atl, Bah, Fla]

String[] nomes = {"bia", "ana"};
Arrays.sort(nomes, Comparator.reverseOrder());
System.out.println(Arrays.toString(nomes));       // [bia, ana]
```

Ordene o array pelo mesmo critério antes de usar `binarySearch`. Em uma entrada desordenada, o resultado é indefinido. Quando há duplicatas, qualquer índice do valor procurado pode ser devolvido. Use o sinal negativo para reconhecer ausência e aplique `-resultado - 1` para recuperar o ponto de inserção.

## Copiar e preencher

```java
int[] origem = {1, 2, 3};
int[] copia = Arrays.copyOf(origem, 5);          // {1, 2, 3, 0, 0} — completa com 0
int[] trecho = Arrays.copyOfRange(origem, 1, 3); // {2, 3} — intervalo [de, ate)
int[] cheio = new int[3];
Arrays.fill(cheio, 7);                            // {7, 7, 7}
Arrays.setAll(cheio, i -> i * 2);                 // {0, 2, 4}
System.out.println(Arrays.toString(copia) + " | " + Arrays.toString(trecho));
// [1, 2, 3, 0, 0] | [2, 3]

System.out.println(Arrays.equals(new int[]{1, 2}, new int[]{1, 2}));   // true
System.out.println(Arrays.toString(new int[]{1, 2}));                  // [1, 2]
```

`copyOf` cria um array novo. Para elementos de referência, as posições copiadas continuam apontando para os mesmos objetos.

Ao ampliar o array, `copyOf` preenche as posições adicionais com o valor padrão do tipo. Por exemplo, `int[]` usa `0`, `boolean[]` usa `false` e arrays de referências usam `null`.

## Converter entre array e coleção

```java
String[] arr = {"a", "b", "c"};

List<String> l1 = Arrays.asList(arr);     // view: set ok, add/remove lançam exceção
l1.set(0, "z");                           // ok — altera arr[0]
// l1.add("d");                           // UnsupportedOperationException

List<String> l2 = List.of(arr);           // imutável, cópia dos dados
List<String> l3 = new ArrayList<>(List.of(arr));   // mutável de verdade

arr = l3.toArray(String[]::new);          // volta para array do tipo certo
Stream<String> s = Arrays.stream(arr);    // stream para processar
int[] prim = {1, 2, 3};
IntStream is = Arrays.stream(prim);       // primitivo vira IntStream (sem boxing)
System.out.println(is.sum());             // 6
```

**Armadilha:** `Arrays.asList(arr)` é uma **view** — `l1.set(0, "z")` também troca `arr[0]`.

## Armadilhas comuns

> [!WARNING] `Arrays.asList(array)` devolve uma lista de **tamanho fixo, ligada ao array** — `add`/`remove` lançam `UnsupportedOperationException` e `set` altera o array original. Para uma coleção que cresce, use `new ArrayList<>(...)`.

**Varargs engole arrays de primitivos:**

```java
int[] nums = {1, 2, 3};
List<int[]> l = Arrays.asList(nums);   // List com UM elemento (um int[]), não 3!
List<Integer> ok = Arrays.asList(1, 2, 3);   // o que você provavelmente queria
System.out.println(l.size());          // 1
```

**Comparar arrays com `==`:**

```java
int[] a = {1, 2};
int[] b = {1, 2};
System.out.println(a == b);                 // false — compara referências
System.out.println(Arrays.equals(a, b));    // true — compara conteúdo
System.out.println(Arrays.deepEquals(new int[][]{{1}}, new int[][]{{1}})); // true
```

**Ordenar muda o original:**

```java
List<Integer> original = new ArrayList<>(List.of(3, 1, 2));
Integer[] arr = original.toArray(Integer[]::new);
Arrays.sort(arr);                     // só 'arr' foi ordenado
System.out.println(original);         // [3, 1, 2] (se era cópia independente)
```

## Profundidade

**Ordenação e busca.** A API garante ordenação estável de arrays de objetos. A busca binária reduz o intervalo a cada comparação e usa o critério empregado na ordenação. Os algoritmos de ordenação usados por uma implementação do JDK aparecem nas notas da API.

**Igualdade, hash e texto em matrizes.** Em `int[][]`, `Arrays.equals` compara as referências das linhas. Use `deepEquals` para comparar elementos aninhados, `deepHashCode` para calcular o hash correspondente e `deepToString` para exibir seu conteúdo.

**`asList` é view, não cópia:** o método é varargs, então recebe um array e devolve `List` que aponta para ele. Por isso `set` reflete no array e `add` é proibido — mudar o tamanho exigiria redimensionar o array de trás.

**Boxing:** `Arrays.stream(int[])` devolve `IntStream` (primitivo, sem `Integer` criado); `Arrays.stream(Integer[])` devolve `Stream<Integer>`. Para somas e contagens em volumes grandes, prefira a versão primitiva.

**Genéricos e arrays (JLS §10.5):** arrays são **covariantes** (`Integer[]` é um `Object[]`), mas a passagem por varargs gera avisos de *heap pollution* — é por isso que a API usa `@SafeVarargs` em métodos como `List.of`.
