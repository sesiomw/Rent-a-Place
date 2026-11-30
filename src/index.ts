import login from "./index.html"
import home from "./home.html"
import { db } from "./db"
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const loggedUsers: any = {}

const srv = Bun.serve({
  port: 3000,
  routes: {

    "/": login,

    "/home": home,

    "/login": {
      POST: async (req) => {
        const body = await req.body?.json()
        const query = db.query(`
                    SELECT * FROM user
                    WHERE username=:username
                    LIMIT 1
                `)
        const data: any = query.get({
          ":username": body.username
        })
        if (!data) {
          return Response.json({ msg: "usuário não encontrado" }, { status: 404 })
        }
        const isMatch = await Bun.password.verify(body.password, data.password_hash)
        if (!isMatch) {
          return Response.json({ msg: "senha não confere" }, { status: 401 })
        }
        const uuid = crypto.randomUUID();
        loggedUsers[uuid] = data
        req.cookies.set("ses", uuid)
        return Response.json(isMatch)
      }
    },

    "/login/user": (req) => {
      const ses = req.cookies.get("ses")
      if (!ses || !loggedUsers[ses])
        return Response.json({ msg: "não permitido" }, { status: 401 })
      return Response.json(loggedUsers[ses])
    },

    "/user": {

      GET: (req) => {
        const query = db.query(`SELECT * FROM user`)
        const dbResp = query.all({})
        return Response.json({ message: "deu bom", dbResp })
      },

      POST: async (req) => {
        let body: any;
        try {
          body = await req.json();
        } catch (e: any) {
          return Response.json({
            message: "O JSON tá num formato errado",
            parseError: e
          }, { status: 400 })
        }
        if (!body.username)
          return Response.json({ message: "Falta username" }, { status: 400 })
        if (!body.email)
          return Response.json({ message: "Falta email" }, { status: 400 })
        if (!body.password)
          return Response.json({ message: "Falta password" }, { status: 400 })
        if (!body.telefone)
          return Response.json({ message: "Falta telefone" }, { status: 400 })
        const query = db.query(`
          INSERT INTO user(username, email, password_hash, telefone) 
          VALUES(:username, :email, :password_hash, :telefone)
        `)
        try {
          const hash = await Bun.password.hash(body.password)
          const dbResp = query.run({
            ":username": body.username,
            ":email": body.email,
            ":password_hash": hash,
            ":telefone": body.telefone
          })
          return Response.json({ message: "deu bom", dbResp });
        } catch (e: any) {
          if (e.code == "SQLITE_CONSTRAINT_UNIQUE") {
            return Response.json({
              message: "Username e Email precisam ser únicos",
              code: "UNIQUE:CONSTRAINT"
            }, { status: 400 })
          }
          return Response.json({
            message: "Erro ao inserir no banco de dados",
            dbError: e
          }, { status: 500 })
        }
      },
    },

    "/user/:id": {

      GET: (req) => {
        const query = db.query(`SELECT * FROM user WHERE id = :_id_`)
        const dbResp = query.get({ ":_id_": req.params.id })
        return Response.json(dbResp)
      },

      PUT: async (req) => {
        let body: any;
        try {
          body = await req.json()
        } catch (e: any) {
          return Response.json({
            message: "O JSON tá num formato errado",
            parseError: e
          }, { status: 400 })
        }
        const querySelect = db.query(`SELECT * FROM user WHERE id = :_id_`)
        const dbRespSelect = querySelect.get({ ":_id_": req.params.id })
        if (dbRespSelect == null)
          return Response.json({ message: "ID inexistente" }, { status: 400 })
        if (!body.username)
          return Response.json({ message: "Falta username" }, { status: 400 })
        if (!body.email)
          return Response.json({ message: "Falta email" }, { status: 400 })
        if (!body.password)
          return Response.json({ message: "Falta password" }, { status: 400 })
        if (!body.telefone)
          return Response.json({ message: "Falta telefone" }, { status: 400 })
        const query = db.query(`
          UPDATE user
          SET username = :username, email = :email, password_hash = :password_hash, telefone = :telefone
          WHERE id = :_id_
        `)
        const dbResp = query.run({
          ":username": body.username,
          ":email": body.email,
          ":password_hash": body.password,
          ":telefone": body.telefone
        })
        return Response.json({ message: "Usuário atualizado com sucesso", dbResp })
      },

      DELETE: (req) => {
        const query = db.query(`DELETE FROM user WHERE id = :_id_`)
        const dbResp = query.run({ ":_id_": req.params.id })
        return Response.json({ message: "Usuário deletado", dbResp })
      }
    },

    "/imovel": {

      GET: (req) => {
        const imoveis = db.query(`
    SELECT * FROM imovel
`).all();

        const buscarImagens = db.query(`
    SELECT caminho FROM imagem
    WHERE id_imovel = ?
`);

        const resultado = imoveis.map((imovel: any) => {
          return {
            ...imovel,
            imagens: buscarImagens.all(imovel.id)
          };
        });

        return Response.json(resultado);
      },

      POST: async (req) => {
        const ses = req.cookies.get("ses");

        if (!ses || !loggedUsers[ses]) {
          return Response.json(
            { message: "Usuário não autenticado" },
            { status: 401 }
          );
        }

        const usuario = loggedUsers[ses];
        const formData = await req.formData();
        const body: any = Object.fromEntries(formData.entries());
        const imagens = formData.getAll("imagens").filter(
          (arquivo) => typeof arquivo !== "string" && arquivo.size > 0
        );

        if (imagens.length > 5) {
          return Response.json(
            { message: "O limite é de 5 fotografias por imóvel." },
            { status: 400 }
          );
        }

        console.log("Quantidade de imagens:", imagens.length);
        imagens.forEach((imagem) => {
          if (typeof imagem === "string") return;
          console.log("Arquivo recebido:", imagem.name);
        });

        const query = db.query(`
          INSERT INTO imovel(id_user, telefone, rua, numero, complemento, bairro, cep, cidade, uf, descricao, valor_aluguel, valor_cond, valor_iptu, metragem, qnt_quartos, qnt_banheiros, qnt_garagem) 
          VALUES(:id_user, :telefone, :rua, :numero, :complemento, :bairro, :cep, :cidade, :uf, :descricao, :valor_aluguel, :valor_cond, :valor_iptu, :metragem, :qnt_quartos, :qnt_banheiros, :qnt_garagem)
        `)
        const dbResp = query.run({
          ":id_user": usuario.id,
          ":telefone": usuario.telefone,
          ":rua": body.rua,
          ":numero": body.numero,
          ":complemento": body.complemento,
          ":bairro": body.bairro,
          ":cep": body.cep,
          ":cidade": body.cidade,
          ":uf": body.uf,
          ":descricao": body.descricao,
          ":valor_aluguel": body.valor_aluguel,
          ":valor_cond": body.valor_cond,
          ":valor_iptu": body.valor_iptu,
          ":metragem": body.metragem,
          ":qnt_quartos": body.qnt_quartos,
          ":qnt_banheiros": body.qnt_banheiros,
          ":qnt_garagem": body.qnt_garagem
        })
        const idImovel = Number(dbResp.lastInsertRowid);


        await mkdir("uploads", { recursive: true });

        for (const imagem of imagens) {
          if (typeof imagem === "string") continue;
          const extensao = imagem.type.split("/")[1];
          const nomeArquivo = `${crypto.randomUUID()}.${extensao}`;

          const caminhoArquivo = join("uploads", nomeArquivo);
          const caminhoBanco = `uploads/${nomeArquivo}`;

          const arquivo = await imagem.arrayBuffer();

          await Bun.write(caminhoArquivo, arquivo);

          const queryImagem = db.query(`
            INSERT INTO imagem (id_imovel, caminho)
            VALUES (:id_imovel, :caminho)
        `);
          queryImagem.run({
            ":id_imovel": idImovel,
            ":caminho": caminhoBanco
          });
        }

        return Response.json({ message: "deu bom", dbResp });
      }
    },

    "/imovel/:id": {

      GET: (req) => {
        const query = db.query(`SELECT * FROM imovel WHERE id = :_id_`)
        const dbResp = query.get({ ":_id_": req.params.id })
        return Response.json(dbResp)
      },

      PUT: async (req) => {
        const body: any = await req.json()
        const query = db.query(`
          UPDATE imovel
          SET rua = :rua, numero = :numero, complemento = :complemento, bairro = :bairro, cep = :cep, cidade = :cidade, uf = :uf, descricao = :descricao, valor_aluguel = :valor_aluguel, valor_cond = :valor_cond, valor_iptu = :valor_iptu, metragem = :metragem, qnt_quartos = :qnt_quartos, qnt_banheiros = :qnt_banheiros, qnt_garagem = :qnt_garagem 
          WHERE id = :_id_
        `)
        const dbResp = query.run({
          ":rua": body.rua,
          ":numero": body.numero,
          ":complemento": body.complemento,
          ":bairro": body.bairro,
          ":cep": body.cep,
          ":cidade": body.cidade,
          ":uf": body.uf,
          ":descricao": body.descricao,
          ":valor_aluguel": body.valor_aluguel,
          ":valor_cond": body.valor_cond,
          ":valor_iptu": body.valor_iptu,
          ":metragem": body.metragem,
          ":qnt_quartos": body.qnt_quartos,
          ":qnt_banheiros": body.qnt_banheiros,
          ":qnt_garagem": body.qnt_garagem
        })
        return Response.json({ message: "Imóvel atualizado com sucesso", dbResp })
      },

      DELETE: (req) => {
        const query = db.query(`DELETE FROM imovel WHERE id = :_id_`)
        const dbResp = query.run({ ":_id_": req.params.id })
        return Response.json({ message: "Imóvel deletado", dbResp })
      },
    },

    "/uploads/:nome": (req) => {
      const nome = req.params.nome;
      const caminho = join("uploads", nome);

      return new Response(Bun.file(caminho));
    },

  },
})



console.log(`Server running: ${srv.url}`)
