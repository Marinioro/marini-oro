import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import ProximasDatas from '../components/ProximasDatas'
import OuroDoDia from '../components/OuroDoDia'
import AvisoEstoque from '../components/AvisoEstoque'
import AvisoEncomendas from '../components/AvisoEncomendas'

const partes = [
  { titulo: 'Vendas', texto: 'Registrar venda e ver quanto vendeu e lucrou.', para: '/vendas' },
  { titulo: 'Encomendas', texto: 'Do pedido à entrega, com atrasos em destaque.', para: '/encomendas' },
  { titulo: 'Clientes', texto: 'Cadastro, preferências e datas especiais com aviso.', para: '/clientes' },
  { titulo: 'Peças e custos', texto: 'Ouro, pedras, mão de obra e preço sugerido.', para: '/pecas' },
  { titulo: 'Estoque', texto: 'Onde está cada peça.', para: '/estoque' },
  { titulo: 'Parcelas', texto: 'Quem paga, quando, e comprovantes.' },
  { titulo: 'Consertos', texto: 'Fotos de antes e depois, etapas e valores.' },
]

export default function Inicio() {
  const { perfil } = useAuth()
  const primeiroNome = perfil?.nome?.split(' ')[0]

  return (
    <div>
      <h1 className="titulo-pagina">{primeiroNome ? `Olá, ${primeiroNome}` : 'Olá'}</h1>
      <p className="texto-suave">Bem-vinda ao programa da Marini Oro.</p>
      <Link to="/vendas/nova" className="botao botao-destaque">+ Registrar venda</Link>
      <div className="inicio-quadros">
        <AvisoEncomendas />
        <OuroDoDia />
        <AvisoEstoque />
        <ProximasDatas />
      </div>
      <div className="grade-cartoes">
        {partes.map((p) =>
          p.para ? (
            <Link key={p.titulo} to={p.para} className="cartao cartao-link">
              <h2>{p.titulo}</h2>
              <p>{p.texto}</p>
            </Link>
          ) : (
            <div key={p.titulo} className="cartao cartao-em-breve">
              <h2>{p.titulo}</h2>
              <p>{p.texto}</p>
              <span className="selo">em breve</span>
            </div>
          ),
        )}
      </div>
    </div>
  )
}
