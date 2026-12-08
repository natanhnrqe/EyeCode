---
id: java/jdk/java.lang/string
title: String
type: api
summary: Texto em Java: visão geral da classe, tabela dos métodos que você usa no dia a dia, exemplos por grupo e as armadilhas de imutabilidade e comparação.
level: beginner
duration: 8
officialDocs:
  label: API java.lang.String
  url: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html
related:
  - java/jdk/fundamentos/variables
  - java/jdk/fundamentos/classes
---

> [!INFO] `String` guarda texto imutável. Transformações devolvem um resultado que você pode guardar em outra variável. Para comparar o conteúdo de duas Strings, use `equals()`.

## Visão geral

`String` é a classe do Java para texto e uma das mais usadas da linguagem — nomes, mensagens, chaves de configuração, URLs. O compilador oferece atalhos para ela: literais `"..."` (com pool em tempo de compilação) e concatenação com `+`.

```java
String nome = "Ana";                 // literal — a forma usual
String outro = new String("Ana");    // objeto novo (evite isto)
String vazio = "";                   // String vazia, não nula
```

Métodos que transformam texto devolvem uma `String` e conservam o valor original. Eles podem reutilizar a mesma instância quando o resultado coincide com a entrada.

## Assinaturas

| Método | Retorna | O que faz |
|--------|---------|-----------|
| `length()` | `int` | quantidade de unidades UTF-16 |
| `charAt(int i)` | `char` | unidade UTF-16 na posição `i` |
| `substring(int from[, int to])` | `String` | trecho `[from, to)` |
| `indexOf(String s[, int from])` | `int` | posição de `s` ou `-1` |
| `contains(CharSequence s)` | `boolean` | se contém `s` |
| `startsWith(String)` / `endsWith(String)` | `boolean` | prefixo / sufixo |
| `equals(Object)` / `equalsIgnoreCase(String)` | `boolean` | compara conteúdo |
| `compareTo(String)` | `int` | ordem lexicográfica (0 = igual) |
| `toLowerCase()` / `toUpperCase()` | `String` | muda a caixa |
| `trim()` / `strip()` | `String` | remove espaços das pontas |
| `replace(char, char)` / `replace(CharSequence, CharSequence)` | `String` | troca literal |
| `replaceAll(String regex, String repl)` | `String` | troca por regex |
| `split(String regex[, int limit])` | `String[]` | separa o texto usando um padrão |
| `concat(String)` | `String` | junta (igual a `+`) |
| `format(String fmt, Object... args)` | `String` | formatação com `%s`/`%d` |
| `isBlank()` (Java 11) | `boolean` | vazio **ou** só espaços |
| `lines()` (Java 11) | `Stream<String>` | stream de linhas |
| `codePoints()` | `IntStream` | pontos de código Unicode |
| `codePointCount(int from, int to)` | `int` | conta pontos de código no trecho |
| `getBytes(Charset charset)` | `byte[]` | escreve o texto com a codificação indicada |

## Leitura e acesso

```java
String texto = "  Bem-vindo ao EyeCode!  ";

texto.length();                // 25
texto.charAt(4);                // 'm'
texto.substring(2, 11);        // "Bem-vindo"
texto.indexOf("vindo");         // 6
texto.substring(texto.indexOf("ao"));  // "ao EyeCode!  "
```

Armadilha: posições são em **chars UTF-16** — emoji e símbolos fora do BMP ocupam 2 posições (ver Profundidade).

## Comparação e busca

```java
String a = "oi";
String b = "oi";

a.equals(b);             // true — compara conteúdo (sempre use este)
a.equalsIgnoreCase("OI");// true — ignora maiúsculas
a.compareTo(b);          // 0 — ordem lexicográfica (para ordenar)
a.compareTo("ou");       // número negativo — "oi" vem antes de "ou"
"Ana".contains("n");     // true
"arquivo.txt".endsWith(".txt");  // true
```

> [!WARNING] `a == b` verifica se as referências apontam para o mesmo objeto. Os literais em `"oi" == "oi"` compartilham uma referência. `new String("oi") == "oi"` é `false` porque `new` cria outra instância.

## Transformação

```java
String s = "  Bem-vindo  ";

s.trim();                          // "Bem-vindo" (até U+0020 nas bordas)
s.strip();                         // "Bem-vindo" (Character.isWhitespace)
s.toUpperCase();                   // "  BEM-VINDO  "
s.replace('o', '0');               // troca caractere
s.replace("Bem", "Ola");           // trecho literal
s.replaceAll("\\s+", " ");         // regex: colapsa espaços
s.split(" ");                      // ["", "", "Bem-vindo"]
s.split(" ", -1);                  // ["", "", "Bem-vindo", "", ""]
"Ana".toUpperCase().toLowerCase();  // "ana"
```

Cada chamada devolve seu resultado. Guarde o retorno para aproveitar a transformação. Em `split`, um limite negativo preserva os campos vazios no fim.

## Montagem e formatação

```java
String nome = "Ana";
int idade = 28;

String msg = nome + " tem " + idade + " anos";          // concatenação com +
String msg2 = String.format("%s tem %d anos", nome, idade);  // formatação explícita
String linha = String.join(", ", "a", "b", "c");        // "a, b, c"
```

`+` funciona bem em expressões curtas. `String.format` ajuda a reunir um modelo de mensagem e seus valores. Para acumular texto ao longo de um laço, use `StringBuilder`.

Texto multilinha com text blocks (Java 15+) — sem `\n` manuais:

```java
String sql = """
        SELECT *
        FROM usuarios
        WHERE ativo = true
        """;
```

## Texto e bytes em UTF-8

Escolha a codificação ao escrever bytes e use a mesma escolha ao lê-los. Neste exemplo, as quatro unidades UTF-16 de `café` ocupam cinco bytes em UTF-8.

```java
import java.nio.charset.StandardCharsets;

class Exemplo {
    public static void main(String[] args) {
        String palavra = "café";
        byte[] dados = palavra.getBytes(StandardCharsets.UTF_8);
        String lida = new String(dados, StandardCharsets.UTF_8);
        System.out.println(dados.length);
        System.out.println(lida);
    }
}
```

## Armadilhas comuns

**String nula (`null`) — `.equals` estoura exceção:**

```java
String nome = null;
nome.equals("Ana");          // NullPointerException!
"Ana".equals(nome);          // false — seguro (literal primeiro)
java.util.Objects.equals(nome, "Ana");   // alternativa moderna
```

**Imutabilidade desperdiçada em laços:**

```java
// ruim: cria uma String nova por volta
String total = "";
for (int i = 0; i < 1000; i++) total += i;

// bom: um único buffer reutilizável
StringBuilder sb = new StringBuilder();
for (int i = 0; i < 1000; i++) sb.append(i);
String total2 = sb.toString();
```

**`split` aceita regex.** Para separar por um ponto literal, use `split("\\.")` ou `split(Pattern.quote("."))`. Um ponto sem escape no padrão representa um curinga.

**`charAt` em texto com emoji.** `"👍".charAt(0)` devolve a primeira unidade do par UTF-16. Use `codePoints()` para percorrer o texto por pontos de código.

## Profundidade

**Pool de literais.** O Java compartilha a instância de literais e de expressões constantes do tipo `String`, como `"a" + "b"`.

**Compact strings (Java 9+):** internamente `String` guarda bytes com codificação (latin-1 quando possível), mas isso é detalhe de implementação — para seu código, é texto.

**UTF-16 e pontos de código.** `length()` e `charAt` trabalham com unidades de 16 bits. `"👍".length()` devolve `2`. `offsetByCodePoints` calcula um índice UTF-16 avançando por pontos de código. Para transformar um ponto de código numérico em texto, use `Character.toString(int)`.

**Espaços e texto vazio.** `isEmpty()` confere o comprimento zero. `isBlank()` aceita também texto formado apenas pelos caracteres reconhecidos por `Character.isWhitespace`. `strip()` usa essa mesma regra nas extremidades e preserva o espaço inquebrável `\u00A0`.

**`char` e `String`.** Aspas simples delimitam um literal `char`, como `'a'`. Aspas duplas delimitam uma `String`, como `"a"`. Use `String.valueOf(ch)` para converter um `char` em texto antes de comparar com `equals`.
