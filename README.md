# Projeto_FlexWash_216 🚗💦

Projeto de Desenvolvimento de Software de Gerenciamento de Lava Rápido.

## 👥 Integrantes
* **Leonardo Konishi Brito**
* **Rilary Fantine Lima Gomes**
* **Gustavo Melo Pereira**
* **Geovana Souza Corrêa**
* **Alexandre Guilherme dos Santos Nascimento**
* **Henrique Nunes Silva**

---

## 🌐 Acesso ao sistema

O FlexWash está no ar:

| Área | Link | Para quem |
|---|---|---|
| **Cliente** | [projeto-flexwash-216.onrender.com/cliente](https://projeto-flexwash-216.onrender.com/cliente) | Clientes: cadastro, agendamento e acompanhamento da lavagem |
| **Gestão (equipe)** | [projeto-flexwash-216.onrender.com/gestao](https://projeto-flexwash-216.onrender.com/gestao) | Funcionários (pátio) e administrador |

> O servidor usa o plano grátis do Render e "dorme" sem uso: o primeiro acesso pode levar cerca de 1 minuto (o site mostra "Ligando o servidor…").

📊 **Apresentação do projeto:** [docs/apresentacao-flexwash.pdf](docs/apresentacao-flexwash.pdf)

---

## 🎯 Escopo

A proposta do sistema é criar uma plataforma simples e eficiente para o gerenciamento completo da empresa Lava Rápido Flex. O software permitirá o cadastro de clientes, registro de veículos, controle dos tipos de lavagem, gestão de comissões dos funcionários e suporte a serviços de entrega e recolha (Leva e Trás).

A aplicação será utilizada no dia a dia da empresa, auxiliando no atendimento e na administração dos serviços prestados. Com isso, a empresa terá maior organização, agilidade, autonomia para os clientes e controlo financeiro centralizado.

---

## 💻 Tecnologias Utilizadas

- **Front-end**: React, Vite, Tailwind CSS, Lucide React e React Router DOM (Single Page Application).
- **Back-end**: Node.js, Express.js, CORS e JWT (Autenticação baseada em tokens).
- **Banco de Dados**: MySQL.
- **Hospedagem/Deploy**: Render (frontend como Static Site e API Node como Web Service), banco MySQL na Aiven.

---

## 🗄️ Arquitetura e Estrutura do Projeto

O projeto utiliza React + Vite no frontend com estilização em Tailwind CSS e CSS modularizado por página, além de integração com API para persistência de dados e deploy no Render (frontend como Static Site e API como Web Service). O banco de dados relacional em MySQL foi modelado para abranger cadastros base, operações e o financeiro.

```text
Projeto_FlexWash_216/
├── backend/                 # API Node.js + Express
│   ├── config/              # Configuração do JWT
│   ├── controllers/         # Lógica das rotas
│   ├── endpoints/, routes/  # Rotas da API
│   ├── middleware/          # Autenticação, perfis e limites de acesso
│   ├── services/            # Regras de negócio (preços, agenda, comissões)
│   ├── tests/               # Testes automatizados (node --test)
│   └── server.js            # Ponto de entrada da API
├── frontend/                # React + Vite (SPA)
│   ├── public/              # Arquivos estáticos (favicon)
│   └── src/
│       ├── componentes/     # Componentes reutilizáveis
│       ├── paginas/         # Telas do cliente e da gestão
│       ├── utils/           # Chamadas à API, sessão, máscaras e datas
│       ├── App.jsx          # Rotas (/cliente e /gestao)
│       └── main.jsx         # Ponto de entrada do React
├── docs/                    # Apresentação do projeto (PDF)
├── render.yaml              # Blueprint do backend no Render
├── DEPLOY.md                # Passo a passo da publicação
└── README.md
```
