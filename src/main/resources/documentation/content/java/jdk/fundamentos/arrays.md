---
id: java/jdk/fundamentos/arrays
title: Arrays em Java
summary: Crie vetores de tamanho fixo, percorra seus índices e trabalhe com cópias e matrizes.
level: beginner
duration: 9
officialDocs:
  label: Arrays na especificação do Java
  url: https://docs.oracle.com/javase/specs/jls/se21/html/jls-10.html
related:
  - java/jdk/java.util/arrays
  - java/jdk/fundamentos/variables
---

> [!INFO] Um array guarda posições numeradas a partir de zero. O tamanho fica definido na criação e pode ser lido em `length`. Você pode trocar o valor de cada posição.

## Criação e acesso

Crie um array pelo tamanho quando só souber quantas posições serão usadas. As posições de `int[]` começam em zero, as de `boolean[]` em `false` e as de arrays de referências, como `String[]`, em `null`. Um inicializador entre chaves dá os valores e determina o tamanho.

```java
int[] vagas = new int[3];
int[] medidas = {4, 6, 9};
medidas[1] = 8;
System.out.println(medidas.length);
System.out.println(medidas[medidas.length - 1]);
```

O console mostra `3` e `9`. A atribuição mudou o elemento do índice `1`. Antes de usar um índice recebido, confirme que ele é maior ou igual a zero e menor que `length`. Um array vazio tem comprimento zero.

> [!WARNING] Uma posição fora do intervalo lança `ArrayIndexOutOfBoundsException`. Teste `length > 0` antes de calcular e acessar a última posição.

## Iteração e cálculo

Use um `for` por índice quando o cálculo depende da posição. Use `for-each` quando precisa ler cada valor em ordem. Com um `int[]`, a variável do `for-each` recebe uma cópia do inteiro nesta passagem.

```java
int[] ajustes = {-8, -3, -12};
int total = 0;
for (int ajuste : ajustes) {
    total += ajuste;
}
System.out.println(total);
```

A soma começa em `0` e o console mostra `-23`. Para achar extremos em um array com conteúdo, comece com um elemento existente como candidato. Para calcular uma média com decimais, trate primeiro o caso vazio e converta um dos lados da divisão para `double`.

## Busca linear

A busca linear visita cada posição a partir do início. Devolva o índice assim que achar a primeira ocorrência. Um retorno `-1` indica ausência.

```java
static int primeiroIndice(int[] valores, int alvo) {
    for (int i = 0; i < valores.length; i++) {
        if (valores[i] == alvo) return i;
    }
    return -1;
}
```

O método funciona em qualquer ordem e devolve `-1` para um array vazio. Em um array ordenado, `Arrays.binarySearch` oferece outra forma de buscar, com um contrato próprio para ausências e duplicatas.

## Referências e cópias

Atribuir um array a outra variável copia a referência. As duas variáveis dão acesso às mesmas posições. Use `Arrays.copyOf` para obter outro array e `Arrays.copyOfRange` para copiar um intervalo com fim exclusivo.

```java
int[] origem = {4, 6, 9};
int[] copia = java.util.Arrays.copyOf(origem, origem.length);
copia[0] = 99;
System.out.println(java.util.Arrays.toString(origem));
System.out.println(java.util.Arrays.toString(copia));
```

A saída mostra `[4, 6, 9]` e depois `[99, 6, 9]`. Quando os elementos são referências, a cópia cria outras posições que apontam para os mesmos objetos.

## Matrizes e linhas irregulares

Em `int[][]`, cada posição do array externo referencia outro array de inteiros. Leia `mapa.length` para contar linhas e `mapa[i].length` para medir uma linha. As linhas podem ter comprimentos diferentes.

```java
int[][] mapa = {{3, 4}, {5}, {}};
for (int[] linha : mapa) {
    int subtotal = 0;
    for (int valor : linha) {
        subtotal += valor;
    }
    System.out.println(subtotal);
}
```

O console mostra `7`, `5` e `0` em linhas separadas. `new int[2][3]` cria duas linhas preenchidas com três zeros cada. Em `new int[2][]`, as duas referências para linhas começam em `null`. Atribua um array a cada linha antes de percorrê-la.

Use `Arrays.deepToString` para mostrar vetores aninhados e `Arrays.deepEquals` para comparar seu conteúdo. Ao copiar apenas o array externo da matriz, as referências para as linhas continuam compartilhadas.
