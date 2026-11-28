# Querylite

Type SQL, get a table. A small query engine over in-memory tables, with a sample orders table to play with.

![Querylite](docs/screenshots/query.png)

## Supported SQL
`SELECT` with `*`, expressions and aliases. `WHERE` with `AND`, `OR`, `NOT`, comparisons, `LIKE`, `IN` and `IS [NOT] NULL`. `GROUP BY` with `COUNT`, `SUM`, `AVG`, `MIN` and `MAX`. `ORDER BY` on several keys with `ASC` or `DESC`, and `LIMIT`.

## How it works
`src/sql.js` has a tokenizer, a recursive descent parser that builds a small syntax tree with the usual precedence, and an executor. Null follows SQL: arithmetic with null is null and a comparison with null never matches. Errors name the missing column, table, keyword or function.

## Tests
Tokens, parse output, filters and precedence, arithmetic and null handling, LIKE and IN, multi-key ordering, aggregates with and without groups, aggregates on an empty set and error messages.

## Run
```
npm test
npm start   # http://localhost:8819
```
Ctrl+Enter runs the query.
