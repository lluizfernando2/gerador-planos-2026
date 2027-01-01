// Dados oficiais extraídos diretamente dos Guias do Currículo Priorizado 2027 (SEDUC-SP)
// Fontes:
// - Matema_tica_-_Anos_Finais_-_2027_4b3d31fb.pdf (páginas 146–157)
// - Matema_tica_-_Ensino_M_dio_-_2027_a6596158.pdf (páginas 96–101)
// Gerado por scripts/extract_farol_prova_paulista.mjs

export interface FarolContentRow {
  conteudoAvaliado: string;
  aulas: string;
  lessonNums: number[];
}

export interface FarolAeBlock {
  aeCode: string;
  questoes: number;
  descricao: string;
  descritores: string[];
  conteudos: FarolContentRow[];
}

export interface ProvaPaulistaFarol {
  disciplina: string;
  segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  serie: string;
  bimestre: string;
  totalQuestoes: number;
  alinhamentoExame: string;
  blocos: FarolAeBlock[];
}

export const PROVA_PAULISTA_FAROL_DATA: ProvaPaulistaFarol[] = [
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "6º Ano",
    "bimestre": "1º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE1",
        "questoes": 5,
        "descricao": "Compor e decompor números naturais de diferentes ordens, reconhecendo as características do sistema de numeração decimal.",
        "descritores": [
          "9EF - D24"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Reconhecer o valor posicional de um algarismo em um número natural de 4 ou mais ordens, inclusive a função do zero na escrita do número.",
            "aulas": "2, 5 e 6",
            "lessonNums": [
              2,
              5,
              6
            ]
          },
          {
            "conteudoAvaliado": "Associar um número natural de 4 ou mais ordens à sua decomposição em ordens ou em adições.",
            "aulas": "2, 3, 4 e 5",
            "lessonNums": [
              2,
              3,
              4,
              5
            ]
          },
          {
            "conteudoAvaliado": "Associar um número natural de 4 ou mais ordens à sua decomposição em adições e multiplicações por múltiplos de 10.",
            "aulas": "3 e 4",
            "lessonNums": [
              3,
              4
            ]
          }
        ]
      },
      {
        "aeCode": "AE2",
        "questoes": 2,
        "descricao": "Comparar e ordenar números naturais de diferentes ordens, utilizando, inclusive, a reta numérica como suporte.",
        "descritores": [
          "9EF - D16"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar números naturais na reta numérica.",
            "aulas": "7, 8 e 10",
            "lessonNums": [
              7,
              8,
              10
            ]
          }
        ]
      },
      {
        "aeCode": "AE3",
        "questoes": 13,
        "descricao": "Resolver problemas envolvendo as quatro operações fundamentais com números naturais, por meio de estratégias diversas.",
        "descritores": [
          "9EF - D19",
          "9EF - D18"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar números naturais na reta numérica.",
            "aulas": "12 e 30",
            "lessonNums": [
              12,
              30
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação com números naturais ou de divisão com divisor de 1 algarismo.",
            "aulas": "16, 18, 21, 22 e 24",
            "lessonNums": [
              16,
              18,
              21,
              22,
              24
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação com números naturais de diferentes ordens.",
            "aulas": "17, 18 e 19",
            "lessonNums": [
              17,
              18,
              19
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números naturais por cálculo mental e escrito.",
            "aulas": "13, 14 e 15",
            "lessonNums": [
              13,
              14,
              15
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números naturais de 3 ou mais algarismos.",
            "aulas": "11, 13, 14 e 15",
            "lessonNums": [
              11,
              13,
              14,
              15
            ]
          },
          {
            "conteudoAvaliado": "Calcular multiplicação com números naturais ou divisão com divisor de 1 algarismo.",
            "aulas": "17, 18, 23, 24 e 25",
            "lessonNums": [
              17,
              18,
              23,
              24,
              25
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de duas ou mais operações com números naturais.",
            "aulas": "19, 28 e 29",
            "lessonNums": [
              19,
              28,
              29
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "6º Ano",
    "bimestre": "2º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE4",
        "questoes": 10,
        "descricao": "Representar frações associadas às ideias de partes de inteiros, reconhecendo frações equivalentes.",
        "descritores": [
          "9EF - D23",
          "9EF - D22"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Reconhecer a fração associada à ideia de parte-todo.",
            "aulas": "1, 2, 4 e 5",
            "lessonNums": [
              1,
              2,
              4,
              5
            ]
          },
          {
            "conteudoAvaliado": "Calcular uma fração equivalente a uma fração dada.",
            "aulas": "3, 4 e 5",
            "lessonNums": [
              3,
              4,
              5
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer frações equivalentes.",
            "aulas": "3 e 5",
            "lessonNums": [
              3,
              5
            ]
          }
        ]
      },
      {
        "aeCode": "AE5",
        "questoes": 5,
        "descricao": "Comparar e ordenar frações associadas à ideia de partes de inteiros, utilizando, inclusive, equivalência, representações visuais e a reta numérica como suporte.",
        "descritores": [
          "9EF - D23"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar frações na reta numérica.",
            "aulas": "6, 8 e 10",
            "lessonNums": [
              6,
              8,
              10
            ]
          },
          {
            "conteudoAvaliado": "Comparar frações com apoio da reta numérica.",
            "aulas": "7 e 8",
            "lessonNums": [
              7,
              8
            ]
          },
          {
            "conteudoAvaliado": "Comparar e ordenar frações, inclusive com apoio da reta numérica.",
            "aulas": "7 e 9",
            "lessonNums": [
              7,
              9
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer frações equivalentes.",
            "aulas": "9",
            "lessonNums": [
              9
            ]
          }
        ]
      },
      {
        "aeCode": "AE6",
        "questoes": 2,
        "descricao": "Resolver problemas envolvendo cálculo da fração de uma quantidade, cujo resultado é um número natural.",
        "descritores": [],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas de fração de uma quantidade, com resultado inteiro, em contextos de grandezas e medidas.",
            "aulas": "13, 14 e 15",
            "lessonNums": [
              13,
              14,
              15
            ]
          }
        ]
      },
      {
        "aeCode": "AE7",
        "questoes": 3,
        "descricao": "Resolver problemas que envolvam adição ou subtração de números racionais positivos na representação fracionária, por meio de estratégias diversas.",
        "descritores": [
          "9EF - D22"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com frações de mesmo denominador.",
            "aulas": "17 e 18",
            "lessonNums": [
              17,
              18
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com frações de denominadores diferentes.",
            "aulas": "21 e 22",
            "lessonNums": [
              21,
              22
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer a fração associada à ideia de parte-todo.",
            "aulas": "30",
            "lessonNums": [
              30
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "6º Ano",
    "bimestre": "3º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE8",
        "questoes": 9,
        "descricao": "Reconhecer que os números racionais positivos podem ser expressos nas formas fracionária e decimal, estabelecendo relações entre essas representações.",
        "descritores": [
          "9EF - D21",
          "9EF - D17"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma fração à sua representação decimal, e vice-versa, por meio da divisão.",
            "aulas": "1, 2, 6, 8, 9 e 10",
            "lessonNums": [
              1,
              2,
              6,
              8,
              9,
              10
            ]
          },
          {
            "conteudoAvaliado": "Associar uma fração à sua representação decimal, e vice-versa, usando divisões por 10, por 100 e por 1 000.",
            "aulas": "1 e 3",
            "lessonNums": [
              1,
              3
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer a fração como resultado de uma divisão entre números inteiros.",
            "aulas": "6",
            "lessonNums": [
              6
            ]
          },
          {
            "conteudoAvaliado": "Localizar números decimais na reta numérica.",
            "aulas": "7, 8 e 10",
            "lessonNums": [
              7,
              8,
              10
            ]
          },
          {
            "conteudoAvaliado": "Associar uma quantia em reais a uma composição equivalente de cédulas e moedas, e vice-versa.",
            "aulas": "1",
            "lessonNums": [
              1
            ]
          }
        ]
      },
      {
        "aeCode": "AE9",
        "questoes": 3,
        "descricao": "Comparar e ordenar números decimais em contextos envolvendo grandezas e medidas, utilizando, inclusive, a reta numérica como suporte.",
        "descritores": [
          "9EF - D24"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Comparar números decimais usando o valor posicional dos algarismos.",
            "aulas": "11, 13, 14 e 15",
            "lessonNums": [
              11,
              13,
              14,
              15
            ]
          }
        ]
      },
      {
        "aeCode": "AE10",
        "questoes": 8,
        "descricao": "Resolver problemas que envolvam as quatro operações fundamentais com números racionais positivos na representação decimal, por meio de estratégias diversas, em contextos envolvendo grandezas e medidas.",
        "descritores": [
          "9EF - D26"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números decimais, inclusive no sistema monetário brasileiro.",
            "aulas": "16, 17, 18 e 20",
            "lessonNums": [
              16,
              17,
              18,
              20
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números decimais em contextos de grandezas e medidas e do sistema monetário.",
            "aulas": "17 e 18",
            "lessonNums": [
              17,
              18
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números decimais por algoritmos de cálculo escrito.",
            "aulas": "17",
            "lessonNums": [
              17
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão de um número decimal por um número inteiro, inclusive com conversões de unidades de medida.",
            "aulas": "22, 26 e 28",
            "lessonNums": [
              22,
              26,
              28
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números decimais, inclusive com conversões de unidades de medida.",
            "aulas": "25 e 29",
            "lessonNums": [
              25,
              29
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "7º Ano",
    "bimestre": "1º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE1",
        "questoes": 17,
        "descricao": "Resolver problemas que envolvam operações com números inteiros, por meio de estratégias diversas.",
        "descritores": [
          "9EF - D20",
          "9EF - D19",
          "9EF - D18"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números naturais, inclusive com apoio da reta numérica.",
            "aulas": "2, 4 e 5",
            "lessonNums": [
              2,
              4,
              5
            ]
          },
          {
            "conteudoAvaliado": "Calcular multiplicação ou divisão com números naturais, inclusive com apoio da reta numérica.",
            "aulas": "3, 4, 5 e 7",
            "lessonNums": [
              3,
              4,
              5,
              7
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números naturais por meio de estratégias diversas.",
            "aulas": "6, 8 e 10",
            "lessonNums": [
              6,
              8,
              10
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números naturais, reconhecendo a divisão como operação inversa da multiplicação.",
            "aulas": "6, 7, 8, 9 e 10",
            "lessonNums": [
              6,
              7,
              8,
              9,
              10
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números inteiros.",
            "aulas": "17, 18, 19, 20 e 30",
            "lessonNums": [
              17,
              18,
              19,
              20,
              30
            ]
          },
          {
            "conteudoAvaliado": "Localizar números naturais na reta numérica.",
            "aulas": "1",
            "lessonNums": [
              1
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números inteiros.",
            "aulas": "21, 24, 25, 27, 28 e 29",
            "lessonNums": [
              21,
              24,
              25,
              27,
              28,
              29
            ]
          }
        ]
      },
      {
        "aeCode": "AE2",
        "questoes": 3,
        "descricao": "Comparar e ordenar números inteiros, utilizando, inclusive, a reta numérica como recurso.",
        "descritores": [
          "9EF - D16"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar números inteiros na reta numérica.",
            "aulas": "11, 12, 13, 14 e 15",
            "lessonNums": [
              11,
              12,
              13,
              14,
              15
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "7º Ano",
    "bimestre": "2º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE3",
        "questoes": 7,
        "descricao": "Representar frações associadas às ideias de partes de inteiros, resultado da divisão, razão e operador.",
        "descritores": [
          "9EF - D22",
          "9EF - D21"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Reconhecer a fração como resultado de uma divisão entre números inteiros.",
            "aulas": "3 e 4",
            "lessonNums": [
              3,
              4
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer a fração associada à ideia de razão.",
            "aulas": "3 e 5",
            "lessonNums": [
              3,
              5
            ]
          },
          {
            "conteudoAvaliado": "Associar uma fração à sua representação decimal, e vice-versa, por meio da divisão.",
            "aulas": "3, 4, 5 e 6",
            "lessonNums": [
              3,
              4,
              5,
              6
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer a fração associada à ideia de parte-todo.",
            "aulas": "3, 4, 5 e 6",
            "lessonNums": [
              3,
              4,
              5,
              6
            ]
          }
        ]
      },
      {
        "aeCode": "AE4",
        "questoes": 2,
        "descricao": "Comparar e ordenar números racionais, nas representações decimal e fracionária, em diferentes contextos, e associá-los a pontos da reta numérica.",
        "descritores": [
          "9EF - D26"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma quantia em reais a uma composição equivalente de cédulas e moedas, e vice-versa.",
            "aulas": "1",
            "lessonNums": [
              1
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer frações equivalentes.",
            "aulas": "8 e 10",
            "lessonNums": [
              8,
              10
            ]
          }
        ]
      },
      {
        "aeCode": "AE5",
        "questoes": 2,
        "descricao": "Resolver problemas envolvendo as quatro operações fundamentais com frações, por meio de estratégias diversas de cálculo.",
        "descritores": [
          "9EF - D25"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Calcular adição ou subtração com frações de denominadores diferentes.",
            "aulas": "11 e 12",
            "lessonNums": [
              11,
              12
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de fração de uma quantidade em contextos de grandezas e medidas.",
            "aulas": "14 e 15",
            "lessonNums": [
              14,
              15
            ]
          }
        ]
      },
      {
        "aeCode": "AE6",
        "questoes": 9,
        "descricao": "Resolver problemas envolvendo as quatro operações fundamentais com números racionais nas formas fracionária e decimal, estabelecendo relações entre essas representações.",
        "descritores": [
          "9EF - D26",
          "9EF - D17"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números decimais em contextos de grandezas e medidas.",
            "aulas": "22, 24 e 25",
            "lessonNums": [
              22,
              24,
              25
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números decimais em contextos de grandezas e medidas.",
            "aulas": "23, 24, 25, 26 e 28",
            "lessonNums": [
              23,
              24,
              25,
              26,
              28
            ]
          },
          {
            "conteudoAvaliado": "Localizar números decimais na reta numérica.",
            "aulas": "21 e 30",
            "lessonNums": [
              21,
              30
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "7º Ano",
    "bimestre": "3º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE7",
        "questoes": 4,
        "descricao": "Representar a relação entre duas grandezas, por meio de letras e símbolos, diferenciando variáveis de incógnitas.",
        "descritores": [
          "9EF - D30",
          "9EF - D13",
          "9EF - D33"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação em contexto real à expressão algébrica que a representa.",
            "aulas": "3 e 4",
            "lessonNums": [
              3,
              4
            ]
          },
          {
            "conteudoAvaliado": "Calcular a área de retângulos, quadrados ou triângulos a partir das medidas da base e da altura.",
            "aulas": "1 e 2",
            "lessonNums": [
              1,
              2
            ]
          },
          {
            "conteudoAvaliado": "Calcular o valor numérico de uma expressão algébrica, como a da área de retângulos e quadrados.",
            "aulas": "2 e 4",
            "lessonNums": [
              2,
              4
            ]
          },
          {
            "conteudoAvaliado": "Associar uma sequência numérica à expressão algébrica que permite calcular qualquer termo.",
            "aulas": "7 e 8",
            "lessonNums": [
              7,
              8
            ]
          }
        ]
      },
      {
        "aeCode": "AE8",
        "questoes": 16,
        "descricao": "Resolver problemas representados por equações polinomiais do 1º grau, utilizando as propriedades da igualdade.",
        "descritores": [
          "9EF - D33"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Determinar o valor desconhecido que torna verdadeira uma igualdade envolvendo adição, subtração e multiplicação.",
            "aulas": "11 e 12",
            "lessonNums": [
              11,
              12
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer que uma igualdade se mantém ao adicionar ou subtrair o mesmo número nos dois membros.",
            "aulas": "11 e 15",
            "lessonNums": [
              11,
              15
            ]
          },
          {
            "conteudoAvaliado": "Associar uma situação-problema à equação do 1º grau que a representa.",
            "aulas": "13, 14, 21, 24, 26 e 30",
            "lessonNums": [
              13,
              14,
              21,
              24,
              26,
              30
            ]
          },
          {
            "conteudoAvaliado": "Calcular a solução de uma equação do 1º grau com números inteiros (ax + b = c).",
            "aulas": "16, 19, 20, 22 e 23",
            "lessonNums": [
              16,
              19,
              20,
              22,
              23
            ]
          },
          {
            "conteudoAvaliado": "Calcular a solução de uma equação do 1º grau com números racionais (frações e decimais).",
            "aulas": "17 e 19",
            "lessonNums": [
              17,
              19
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que recaem em equações do 1º grau.",
            "aulas": "18, 24, 25, 26, 27, 28 e 29",
            "lessonNums": [
              18,
              24,
              25,
              26,
              27,
              28,
              29
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "8º Ano",
    "bimestre": "1º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE1",
        "questoes": 19,
        "descricao": "Resolver problemas que envolvam cálculos com números racionais, inclusive potências de expoentes inteiros, utilizando propriedades operatórias.",
        "descritores": [
          "9EF - D26",
          "9EF - D16"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar números decimais na reta numérica.",
            "aulas": "1 e 3",
            "lessonNums": [
              1,
              3
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números decimais por meio de estratégias diversas.",
            "aulas": "3 e 5",
            "lessonNums": [
              3,
              5
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números inteiros.",
            "aulas": "2, 4, 5 e 9",
            "lessonNums": [
              2,
              4,
              5,
              9
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números inteiros e decimais.",
            "aulas": "4, 5 e 9",
            "lessonNums": [
              4,
              5,
              9
            ]
          },
          {
            "conteudoAvaliado": "Localizar números inteiros na reta numérica.",
            "aulas": "1, 2 e 6",
            "lessonNums": [
              1,
              2,
              6
            ]
          },
          {
            "conteudoAvaliado": "Calcular multiplicação com números inteiros, inclusive com apoio da reta numérica.",
            "aulas": "6",
            "lessonNums": [
              6
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números inteiros, inclusive com apoio da reta numérica.",
            "aulas": "2",
            "lessonNums": [
              2
            ]
          }
        ]
      },
      {
        "aeCode": "AE2",
        "questoes": 1,
        "descricao": "Resolver problemas que envolvem radiciação com números racionais, usando a relação entre potenciação e radiciação.",
        "descritores": [
          "9EF - D18"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Calcular potenciações com números racionais pelas propriedades operatórias da potenciação.",
            "aulas": "30",
            "lessonNums": [
              30
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "8º Ano",
    "bimestre": "2º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE3",
        "questoes": 8,
        "descricao": "Calcular o valor numérico de expressões algébricas, utilizando as propriedades das operações.",
        "descritores": [
          "9EF - D30",
          "9EF - D18"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação do cotidiano à expressão algébrica que a representa, inclusive perímetros e áreas de quadrados e retângulos.",
            "aulas": "1 e 2",
            "lessonNums": [
              1,
              2
            ]
          },
          {
            "conteudoAvaliado": "Calcular o valor numérico de uma expressão algébrica com números racionais, substituindo as variáveis por números.",
            "aulas": "2 e 3",
            "lessonNums": [
              2,
              3
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de valor numérico de uma expressão algébrica com números racionais.",
            "aulas": "4 e 9",
            "lessonNums": [
              4,
              9
            ]
          },
          {
            "conteudoAvaliado": "Calcular o valor de expressões numéricas com números racionais usando as propriedades das operações.",
            "aulas": "3 e 5",
            "lessonNums": [
              3,
              5
            ]
          }
        ]
      },
      {
        "aeCode": "AE4",
        "questoes": 12,
        "descricao": "Resolver situações-problema que possam ser representadas por equações do 1º grau e/ou sistemas lineares.",
        "descritores": [
          "9EF - D34",
          "9EF - D33"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação-problema à equação do 1º grau que a representa.",
            "aulas": "13, 14 e 15",
            "lessonNums": [
              13,
              14,
              15
            ]
          },
          {
            "conteudoAvaliado": "Calcular a solução de uma equação do 1º grau com uma incógnita usando as propriedades da igualdade.",
            "aulas": "11 e 12",
            "lessonNums": [
              11,
              12
            ]
          },
          {
            "conteudoAvaliado": "Calcular a solução de uma equação do 1º grau com propriedade distributiva ou frações algébricas.",
            "aulas": "16, 17 e 18",
            "lessonNums": [
              16,
              17,
              18
            ]
          },
          {
            "conteudoAvaliado": "Associar uma situação-problema ao sistema de duas equações do 1º grau com duas incógnitas que a representa.",
            "aulas": "21, 22, 24, 25 e 27",
            "lessonNums": [
              21,
              22,
              24,
              25,
              27
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que recaem em sistemas de duas equações do 1º grau com duas incógnitas.",
            "aulas": "24, 25, 27 e 28",
            "lessonNums": [
              24,
              25,
              27,
              28
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "8º Ano",
    "bimestre": "3º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE5",
        "questoes": 14,
        "descricao": "Resolver problemas que envolvem medidas de área de figuras geométricas, utilizando, inclusive, expressões de cálculo e representações no plano cartesiano.",
        "descritores": [
          "9EF - D1",
          "9EF - D9"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar pontos no plano cartesiano a partir das coordenadas (pares ordenados), e vice-versa.",
            "aulas": "1, 2, 3, 4 e 8",
            "lessonNums": [
              1,
              2,
              3,
              4,
              8
            ]
          },
          {
            "conteudoAvaliado": "Localizar a posição de objetos e figuras em representações no plano, como mapas.",
            "aulas": "1, 2 e 8",
            "lessonNums": [
              1,
              2,
              8
            ]
          },
          {
            "conteudoAvaliado": "Medir o perímetro de polígonos representados no plano cartesiano.",
            "aulas": "3, 4 e 5",
            "lessonNums": [
              3,
              4,
              5
            ]
          },
          {
            "conteudoAvaliado": "Classificar polígonos representados no plano cartesiano pelos lados e ângulos.",
            "aulas": "6 e 7",
            "lessonNums": [
              6,
              7
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer as unidades de medida de área e a grandeza volume como espaço ocupado.",
            "aulas": "9, 10 e 19",
            "lessonNums": [
              9,
              10,
              19
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer o número π e sua relação com o comprimento da circunferência.",
            "aulas": "14",
            "lessonNums": [
              14
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer os elementos de prismas e pirâmides (faces, vértices e arestas).",
            "aulas": "20",
            "lessonNums": [
              20
            ]
          },
          {
            "conteudoAvaliado": "Medir o volume de sólidos geométricos por empilhamento de cubos.",
            "aulas": "19",
            "lessonNums": [
              19
            ]
          }
        ]
      },
      {
        "aeCode": "AE6",
        "questoes": 6,
        "descricao": "Resolver problemas que envolvem o cálculo do volume de recipiente cujo formato é o de um bloco retangular.",
        "descritores": [
          "9EF - D2",
          "9EF - D4"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar prismas e pirâmides às suas planificações.",
            "aulas": "21, 22 e 23",
            "lessonNums": [
              21,
              22,
              23
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer os polígonos que formam as faces de prismas e pirâmides pelo número de lados, vértices e ângulos, nomeando-os.",
            "aulas": "22 e 23",
            "lessonNums": [
              22,
              23
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de volume de blocos retangulares ou de cubos.",
            "aulas": "26",
            "lessonNums": [
              26
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "9º Ano",
    "bimestre": "1º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE1",
        "questoes": 20,
        "descricao": "Resolver problemas envolvendo cálculos com números racionais, utilizando as propriedades operatórias.",
        "descritores": [
          "9EF - D26",
          "9EF - D21"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar números inteiros na reta numérica.",
            "aulas": "2 e 3",
            "lessonNums": [
              2,
              3
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números inteiros, inclusive com apoio da reta numérica.",
            "aulas": "3 e 4",
            "lessonNums": [
              3,
              4
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números inteiros.",
            "aulas": "5 e 9",
            "lessonNums": [
              5,
              9
            ]
          },
          {
            "conteudoAvaliado": "Calcular multiplicação ou divisão com números inteiros.",
            "aulas": "6 e 7",
            "lessonNums": [
              6,
              7
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números inteiros.",
            "aulas": "8 e 10",
            "lessonNums": [
              8,
              10
            ]
          },
          {
            "conteudoAvaliado": "Localizar números decimais na reta numérica.",
            "aulas": "11, 12 e 28",
            "lessonNums": [
              11,
              12,
              28
            ]
          },
          {
            "conteudoAvaliado": "Comparar números decimais.",
            "aulas": "12 e 14",
            "lessonNums": [
              12,
              14
            ]
          },
          {
            "conteudoAvaliado": "Associar um número racional na forma fracionária à sua representação decimal, e vice-versa.",
            "aulas": "13, 16 e 21",
            "lessonNums": [
              13,
              16,
              21
            ]
          },
          {
            "conteudoAvaliado": "Calcular uma fração equivalente a uma fração dada.",
            "aulas": "14 e 15",
            "lessonNums": [
              14,
              15
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números decimais.",
            "aulas": "17 e 18",
            "lessonNums": [
              17,
              18
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números decimais positivos e negativos.",
            "aulas": "18, 19 e 20",
            "lessonNums": [
              18,
              19,
              20
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números decimais positivos e negativos por meio de estratégias diversas.",
            "aulas": "18",
            "lessonNums": [
              18
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que envolvam operações fundamentais com números racionais nas formas fracionária e decimal.",
            "aulas": "27 e 28",
            "lessonNums": [
              27,
              28
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "9º Ano",
    "bimestre": "2º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE2",
        "questoes": 4,
        "descricao": "Reconhecer e representar o deslocamento e movimentação de pessoas e objetos utilizando malhas quadriculadas, mapas, croquis, vistas aéreas, entre outros.",
        "descritores": [
          "9EF - D1"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Localizar a posição de objetos em mapas, croquis ou planta baixa, a partir de dois pontos de referência (mais longe de um e mais perto de outro).",
            "aulas": "1, 4 e 5",
            "lessonNums": [
              1,
              4,
              5
            ]
          },
          {
            "conteudoAvaliado": "Localizar pontos no plano cartesiano a partir das coordenadas, e vice-versa, com e sem o apoio de malha quadriculada.",
            "aulas": "2 e 4",
            "lessonNums": [
              2,
              4
            ]
          }
        ]
      },
      {
        "aeCode": "AE3",
        "questoes": 4,
        "descricao": "Representar pontos no plano por meio de coordenadas cartesianas, utilizando essa noção para representar deslocamentos e determinar perímetros de polígonos.",
        "descritores": [
          "9EF - D6",
          "9EF - D1"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Reconhecer giros de um quarto de volta, meia volta e volta inteira, associando-os a 90°, 180° e 360°.",
            "aulas": "7, 8 e 10",
            "lessonNums": [
              7,
              8,
              10
            ]
          },
          {
            "conteudoAvaliado": "Localizar a posição de objetos em mapas, croquis ou planta baixa, a partir de dois pontos de referência (mais longe de um e mais perto de outro).",
            "aulas": "5 e 9",
            "lessonNums": [
              5,
              9
            ]
          }
        ]
      },
      {
        "aeCode": "AE4",
        "questoes": 12,
        "descricao": "Resolver problemas que envolvam relações de proporcionalidade, inclusive escalas, porcentagem e ampliações e/ou reduções proporcionais.",
        "descritores": [
          "9EF - D29",
          "9EF - D1"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas que envolvam grandezas diretamente proporcionais, com base na ideia de proporção e na constante de proporcionalidade.",
            "aulas": "11, 12, 13, 14, 17 e 22",
            "lessonNums": [
              11,
              12,
              13,
              14,
              17,
              22
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que envolvam grandezas diretamente proporcionais, inclusive com constante de proporcionalidade não inteira.",
            "aulas": "12, 13, 15 e 22",
            "lessonNums": [
              12,
              13,
              15,
              22
            ]
          },
          {
            "conteudoAvaliado": "Medir o perímetro de regiões retangulares na malha quadriculada ou no plano cartesiano.",
            "aulas": "16",
            "lessonNums": [
              16
            ]
          },
          {
            "conteudoAvaliado": "Localizar a posição de objetos em mapas, croquis e outras representações gráficas, inclusive com uso de escala.",
            "aulas": "21 e 23",
            "lessonNums": [
              21,
              23
            ]
          },
          {
            "conteudoAvaliado": "Localizar e representar deslocamentos no plano cartesiano, inclusive com uso de escala.",
            "aulas": "23 e 24",
            "lessonNums": [
              23,
              24
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer o que se conserva e o que muda na ampliação ou redução de polígonos (ângulos, lados, perímetro).",
            "aulas": "17 e 18",
            "lessonNums": [
              17,
              18
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO FUNDAMENTAL ANOS FINAIS",
    "serie": "9º Ano",
    "bimestre": "3º Bimestre",
    "totalQuestoes": 20,
    "alinhamentoExame": "SAEB e SARESP",
    "blocos": [
      {
        "aeCode": "AE4",
        "questoes": 8,
        "descricao": "Resolver problemas que envolvam relações de proporcionalidade, inclusive escalas, porcentagem e ampliações e/ou reduções proporcionais.",
        "descritores": [
          "9EF - D28"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar as porcentagens usuais (10%, 25%, 50%, 75% e 100%) à fração ou ao número decimal correspondente.",
            "aulas": "1 e 2",
            "lessonNums": [
              1,
              2
            ]
          },
          {
            "conteudoAvaliado": "Calcular a porcentagem de uma quantidade.",
            "aulas": "2, 3, 6 e 7",
            "lessonNums": [
              2,
              3,
              6,
              7
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de cálculo de porcentagens em contextos reais, inclusive acréscimos e decréscimos percentuais.",
            "aulas": "3, 4 e 9",
            "lessonNums": [
              3,
              4,
              9
            ]
          }
        ]
      },
      {
        "aeCode": "AE5",
        "questoes": 11,
        "descricao": "Analisar informações apresentadas em tabelas e gráficos, para resolver problemas e, inclusive, identificar elementos que podem induzir, às vezes propositadamente, erros de leitura.",
        "descritores": [
          "9EF - D36",
          "9EF - D37"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Ler e interpretar dados em tabelas e gráficos, identificando os elementos que os constituem.",
            "aulas": "11 e 12",
            "lessonNums": [
              11,
              12
            ]
          },
          {
            "conteudoAvaliado": "Associar dados apresentados em tabela à representação gráfica correspondente, e vice-versa.",
            "aulas": "11, 17 e 19",
            "lessonNums": [
              11,
              17,
              19
            ]
          },
          {
            "conteudoAvaliado": "Ler dados em gráficos de colunas, barras ou linhas e em gráficos pictóricos, identificando seus elementos.",
            "aulas": "13, 14 e 17",
            "lessonNums": [
              13,
              14,
              17
            ]
          },
          {
            "conteudoAvaliado": "Ler dados em gráfico de setores, identificando a porcentagem correspondente a um setor.",
            "aulas": "16, 18 e 20",
            "lessonNums": [
              16,
              18,
              20
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas com dados de tabelas ou gráficos, inclusive com porcentagem.",
            "aulas": "12, 15, 18 e 20",
            "lessonNums": [
              12,
              15,
              18,
              20
            ]
          }
        ]
      },
      {
        "aeCode": "AE6",
        "questoes": 1,
        "descricao": "Representar a relação entre duas grandezas por meio de expressões algébricas, calculando o seu valor numérico.",
        "descritores": [
          "9EF - D33"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Determinar se um valor numérico torna verdadeira uma igualdade.",
            "aulas": "24 e 25",
            "lessonNums": [
              24,
              25
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO MÉDIO",
    "serie": "1ª Série",
    "bimestre": "1º Bimestre",
    "totalQuestoes": 25,
    "alinhamentoExame": "ENEM e Provão Paulista",
    "blocos": [
      {
        "aeCode": "AE1",
        "questoes": 14,
        "descricao": "Utilizar operações com números racionais em suas diferentes representações para resolver situações-problema envolvendo grandezas e medidas.",
        "descritores": [
          "H25",
          "H16",
          "H1",
          "H4"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Comparar números racionais nas formas decimal e fracionária, inclusive com apoio da reta numérica.",
            "aulas": "2",
            "lessonNums": [
              2
            ]
          },
          {
            "conteudoAvaliado": "Associar um número racional na forma fracionária à sua representação decimal, e vice-versa.",
            "aulas": "2 e 4",
            "lessonNums": [
              2,
              4
            ]
          },
          {
            "conteudoAvaliado": "Calcular adição ou subtração com números decimais, inclusive representando frações como números decimais.",
            "aulas": "3",
            "lessonNums": [
              3
            ]
          },
          {
            "conteudoAvaliado": "Calcular multiplicação ou divisão com números decimais, inclusive associando frações e decimais.",
            "aulas": "5 e 6",
            "lessonNums": [
              5,
              6
            ]
          },
          {
            "conteudoAvaliado": "Calcular multiplicações com números racionais nas representações decimal e fracionária.",
            "aulas": "5",
            "lessonNums": [
              5
            ]
          },
          {
            "conteudoAvaliado": "Calcular a divisão de um número decimal por um número inteiro ou por outro número decimal.",
            "aulas": "6",
            "lessonNums": [
              6
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de adição ou subtração com números racionais em suas diferentes representações.",
            "aulas": "7",
            "lessonNums": [
              7
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas de multiplicação ou divisão com números racionais em suas diferentes representações.",
            "aulas": "7",
            "lessonNums": [
              7
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas com as quatro operações fundamentais com números racionais em suas diferentes representações.",
            "aulas": "7",
            "lessonNums": [
              7
            ]
          }
        ]
      },
      {
        "aeCode": "AE2",
        "questoes": 6,
        "descricao": "Investigar os processos de cálculo envolvidos na determinação de taxas, índices socioeconômicos, fenômenos científicos e situações do cotidiano que possam ser modelados por expressões algébricas.",
        "descritores": [
          "H19",
          "H16",
          "H15"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação-problema à expressão algébrica que a modela.",
            "aulas": "10, 13 e 15",
            "lessonNums": [
              10,
              13,
              15
            ]
          },
          {
            "conteudoAvaliado": "Diferenciar expressões algébricas de equações e variáveis de incógnitas.",
            "aulas": "10",
            "lessonNums": [
              10
            ]
          },
          {
            "conteudoAvaliado": "Associar uma regularidade à expressão algébrica que a modela.",
            "aulas": "13, 15 e 16",
            "lessonNums": [
              13,
              15,
              16
            ]
          }
        ]
      },
      {
        "aeCode": "AE4",
        "questoes": 5,
        "descricao": "Resolver situações-problema que possam ser modeladas por funções polinomiais de 1º grau, resolvendo equações e usando representações algébricas e geométricas.",
        "descritores": [
          "H16",
          "H21",
          "H12"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação-problema do cotidiano à equação polinomial do 1º grau que a modela.",
            "aulas": "17 e 24",
            "lessonNums": [
              17,
              24
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que recaem em equações do 1º grau.",
            "aulas": "19, 20 e 23",
            "lessonNums": [
              19,
              20,
              23
            ]
          },
          {
            "conteudoAvaliado": "Calcular a solução de uma equação do 1º grau com propriedade distributiva ou frações algébricas.",
            "aulas": "21 e 22",
            "lessonNums": [
              21,
              22
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO MÉDIO",
    "serie": "1ª Série",
    "bimestre": "2º Bimestre",
    "totalQuestoes": 25,
    "alinhamentoExame": "ENEM e Provão Paulista",
    "blocos": [
      {
        "aeCode": "AE3",
        "questoes": 7,
        "descricao": "Reconhecer as funções como relações de dependência unívoca entre duas variáveis, identificando as relações entre duas grandezas, em situações econômicas, sociais e das Ciências da Natureza.",
        "descritores": [
          "H15"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Reconhecer se uma relação de dependência entre duas grandezas é uma função.",
            "aulas": "1, 5 e 8",
            "lessonNums": [
              1,
              5,
              8
            ]
          },
          {
            "conteudoAvaliado": "Associar uma tabela de valores de duas grandezas dependentes à sua representação no plano cartesiano.",
            "aulas": "3, 4, 6 e 7",
            "lessonNums": [
              3,
              4,
              6,
              7
            ]
          },
          {
            "conteudoAvaliado": "Classificar a relação entre duas grandezas em diretamente ou inversamente proporcional por meio de valores numéricos.",
            "aulas": "1",
            "lessonNums": [
              1
            ]
          },
          {
            "conteudoAvaliado": "Associar uma relação entre grandezas dependentes à expressão algébrica que a representa.",
            "aulas": "2 e 4",
            "lessonNums": [
              2,
              4
            ]
          }
        ]
      },
      {
        "aeCode": "AE4",
        "questoes": 18,
        "descricao": "Resolver situações-problema que possam ser modeladas por funções polinomiais de 1º grau, resolvendo equações e usando representações algébricas e geométricas.",
        "descritores": [
          "H20",
          "H15",
          "H24"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Calcular valores da variável dependente e da variável independente a partir da lei de formação de uma função afim f(x) = ax + b.",
            "aulas": "9 e 11",
            "lessonNums": [
              9,
              11
            ]
          },
          {
            "conteudoAvaliado": "Associar o gráfico de uma função afim à sua lei de formação, e vice-versa.",
            "aulas": "10, 13, 17, 19, 22 e 23",
            "lessonNums": [
              10,
              13,
              17,
              19,
              22,
              23
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que envolvem funções afins.",
            "aulas": "12, 13, 15, 16, 20 e 23",
            "lessonNums": [
              12,
              13,
              15,
              16,
              20,
              23
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer a proporcionalidade entre grandezas relacionadas por uma função linear.",
            "aulas": "14",
            "lessonNums": [
              14
            ]
          },
          {
            "conteudoAvaliado": "Associar uma situação-problema, um gráfico ou outras informações à lei de formação da função afim que relaciona as grandezas.",
            "aulas": "9, 10, 21 e 23",
            "lessonNums": [
              9,
              10,
              21,
              23
            ]
          },
          {
            "conteudoAvaliado": "Calcular a taxa de variação de uma função afim.",
            "aulas": "11, 13, 18 e 20",
            "lessonNums": [
              11,
              13,
              18,
              20
            ]
          },
          {
            "conteudoAvaliado": "Classificar uma função afim quanto ao crescimento, a partir da taxa de variação.",
            "aulas": "18",
            "lessonNums": [
              18
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer o significado dos coeficientes da lei de formação de uma função afim, como a taxa de variação.",
            "aulas": "18",
            "lessonNums": [
              18
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO MÉDIO",
    "serie": "1ª Série",
    "bimestre": "3º Bimestre",
    "totalQuestoes": 25,
    "alinhamentoExame": "ENEM e Provão Paulista",
    "blocos": [
      {
        "aeCode": "AE5",
        "questoes": 9,
        "descricao": "Resolver situações-problema que possam ser modeladas por funções polinomiais de 2º grau, resolvendo equações e usando representações algébricas e geométricas.",
        "descritores": [
          "H15"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar a lei de formação de uma função polinomial do 2º grau ao gráfico que a representa.",
            "aulas": "10, 13 e 14",
            "lessonNums": [
              10,
              13,
              14
            ]
          }
        ]
      },
      {
        "aeCode": "AE6",
        "questoes": 16,
        "descricao": "Resolver problemas de otimização envolvendo funções quadráticas, relacionando representações algébricas e geométricas.",
        "descritores": [
          "H20",
          "H15"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Reconhecer, no gráfico de uma função polinomial do 2º grau, as coordenadas do vértice e o ponto de máximo ou de mínimo.",
            "aulas": "17, 18, 19, 20, 21, 22, 23 e 24",
            "lessonNums": [
              17,
              18,
              19,
              20,
              21,
              22,
              23,
              24
            ]
          },
          {
            "conteudoAvaliado": "Associar a lei de formação de uma função polinomial do 2º grau ao gráfico que a representa, inclusive as coordenadas do vértice.",
            "aulas": "17, 18 e 20",
            "lessonNums": [
              17,
              18,
              20
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO MÉDIO",
    "serie": "2ª Série",
    "bimestre": "1º Bimestre",
    "totalQuestoes": 25,
    "alinhamentoExame": "ENEM e Provão Paulista",
    "blocos": [
      {
        "aeCode": "AE1",
        "questoes": 16,
        "descricao": "Utilizar a notação científica para representar medidas e resolver problemas que empregam unidades de medida de diferentes grandezas.",
        "descritores": [
          "H1",
          "H12"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar um número à sua representação em notação científica, e vice-versa.",
            "aulas": "6 e 8",
            "lessonNums": [
              6,
              8
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas com números em notação científica.",
            "aulas": "6, 7 e 8",
            "lessonNums": [
              6,
              7,
              8
            ]
          },
          {
            "conteudoAvaliado": "Associar a área de um quadrado a uma potência de expoente 2 e o volume de um cubo a uma potência de expoente 3.",
            "aulas": "2",
            "lessonNums": [
              2
            ]
          }
        ]
      },
      {
        "aeCode": "AE2",
        "questoes": 8,
        "descricao": "Modelar problemas que possam ser representados por equações polinomiais do 1º e 2º graus, em situações econômicas, sociais e das Ciências da Natureza.",
        "descritores": [
          "H21",
          "H4"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação-problema à equação do 1º grau que a representa.",
            "aulas": "9 e 12",
            "lessonNums": [
              9,
              12
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas que recaem em equações do 1º grau.",
            "aulas": "10, 12, 15 e 16",
            "lessonNums": [
              10,
              12,
              15,
              16
            ]
          }
        ]
      },
      {
        "aeCode": "AE3",
        "questoes": 1,
        "descricao": "Resolver situações-problema que possam ser modeladas por funções exponenciais, resolvendo equações e utilizando as representações algébricas e geométricas.",
        "descritores": [
          "H17"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Classificar a variação de uma grandeza como linear ou exponencial por meio da observação de padrões.",
            "aulas": "17",
            "lessonNums": [
              17
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO MÉDIO",
    "serie": "2ª Série",
    "bimestre": "2º Bimestre",
    "totalQuestoes": 25,
    "alinhamentoExame": "ENEM e Provão Paulista",
    "blocos": [
      {
        "aeCode": "AE3",
        "questoes": 9,
        "descricao": "Resolver situações-problema que possam ser modeladas por funções exponenciais, resolvendo equações e utilizando as representações algébricas e geométricas.",
        "descritores": [
          "H19"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Associar uma situação do mundo real à lei de formação da função exponencial que a modela.",
            "aulas": "3, 4, 7 e 8",
            "lessonNums": [
              3,
              4,
              7,
              8
            ]
          }
        ]
      },
      {
        "aeCode": "AE4",
        "questoes": 1,
        "descricao": "Resolver situações-problema que envolvam cálculos com logaritmo.",
        "descritores": [
          "H12"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas sobre aplicações de logaritmos em contextos diversos.",
            "aulas": "15",
            "lessonNums": [
              15
            ]
          }
        ]
      },
      {
        "aeCode": "AE5",
        "questoes": 15,
        "descricao": "Reconhecer padrões e regularidades, realizando inferências para resolver situações-problema.",
        "descritores": [
          "H19",
          "H24",
          "H2"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Determinar o termo seguinte ou o termo de uma posição distante de uma sequência de números ou figuras a partir da sua lei de formação.",
            "aulas": "17, 21 e 22",
            "lessonNums": [
              17,
              21,
              22
            ]
          },
          {
            "conteudoAvaliado": "Associar uma sequência à expressão algébrica que representa seu padrão ou sua lei de formação.",
            "aulas": "19, 20 e 21",
            "lessonNums": [
              19,
              20,
              21
            ]
          }
        ]
      }
    ]
  },
  {
    "disciplina": "Matemática",
    "segmento": "ENSINO MÉDIO",
    "serie": "2ª Série",
    "bimestre": "3º Bimestre",
    "totalQuestoes": 25,
    "alinhamentoExame": "ENEM e Provão Paulista",
    "blocos": [
      {
        "aeCode": "AE6",
        "questoes": 8,
        "descricao": "Resolver situações-problema que envolvam progressões aritméticas.",
        "descritores": [
          "H2",
          "H24"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Calcular termos de uma progressão aritmética pelo termo geral.",
            "aulas": "2, 3 e 4",
            "lessonNums": [
              2,
              3,
              4
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas com progressões aritméticas.",
            "aulas": "3, 4, 6, 7 e 8",
            "lessonNums": [
              3,
              4,
              6,
              7,
              8
            ]
          },
          {
            "conteudoAvaliado": "Associar uma sequência numérica simples ao seu termo geral.",
            "aulas": "1",
            "lessonNums": [
              1
            ]
          }
        ]
      },
      {
        "aeCode": "AE7",
        "questoes": 8,
        "descricao": "Resolver situações-problema que envolvam progressões geométricas.",
        "descritores": [
          "H2"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Determinar termos de uma sequência numérica com a ideia de progressão geométrica, identificando padrões.",
            "aulas": "9",
            "lessonNums": [
              9
            ]
          },
          {
            "conteudoAvaliado": "Resolver problemas com progressões geométricas.",
            "aulas": "11, 12, 15 e 16",
            "lessonNums": [
              11,
              12,
              15,
              16
            ]
          }
        ]
      },
      {
        "aeCode": "AE8",
        "questoes": 9,
        "descricao": "Resolver problemas que envolvam a aplicação de razões trigonométricas (seno, cosseno e tangente).",
        "descritores": [
          "H8",
          "H12"
        ],
        "conteudos": [
          {
            "conteudoAvaliado": "Resolver problemas com o teorema de Pitágoras.",
            "aulas": "17, 20 e 24",
            "lessonNums": [
              17,
              20,
              24
            ]
          },
          {
            "conteudoAvaliado": "Reconhecer os valores de seno, cosseno e tangente dos ângulos notáveis (30°, 45° e 60°).",
            "aulas": "22 e 24",
            "lessonNums": [
              22,
              24
            ]
          }
        ]
      }
    ]
  }
];
