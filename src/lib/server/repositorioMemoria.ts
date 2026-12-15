// Repositório de pedidos em memória (testes e estrutura inicial).
// A implementação real, ligada ao schema da Etapa B, fica para a integração
// com a frente de Dados; enquanto ela não existe, a rota usa
// RepositorioIndisponivel e o checkout responde 503 CHECKOUT_INDISPONIVEL
// sem chamar o provedor, conforme o contrato.

import type {
  EventoWebhookRegistrado,
  NovoPedido,
  PedidoRepository,
  PedidoResumo,
} from '@/lib/payments/tipos';

export class RepositorioPedidosMemoria implements PedidoRepository {
  readonly pedidos = new Map<string, NovoPedido & { statusAtual: string }>();
  readonly preferencias = new Map<string, { preferenciaId: string; redirectUrl: string }>();
  readonly tentativasFalhas: string[] = [];
  readonly eventos = new Map<string, EventoWebhookRegistrado>();

  async criarPedido(novo: NovoPedido): Promise<{ pedidoId: string }> {
    this.pedidos.set(novo.pedidoId, { ...novo, statusAtual: novo.status });
    return { pedidoId: novo.pedidoId };
  }

  async salvarPreferencia(
    pedidoId: string,
    preferenciaId: string,
    redirectUrl: string,
  ): Promise<void> {
    this.preferencias.set(pedidoId, { preferenciaId, redirectUrl });
  }

  async marcarTentativaFalha(pedidoId: string): Promise<void> {
    this.tentativasFalhas.push(pedidoId);
  }

  async buscarPorId(pedidoId: string): Promise<PedidoResumo | null> {
    const pedido = this.pedidos.get(pedidoId);
    if (!pedido) return null;
    return {
      pedidoId: pedido.pedidoId,
      totalCentavos: pedido.totalCentavos,
      status: pedido.statusAtual,
    };
  }

  async eventoWebhookJaRegistrado(eventoId: string): Promise<boolean> {
    return this.eventos.has(eventoId);
  }

  async registrarEventoWebhook(evento: EventoWebhookRegistrado): Promise<void> {
    this.eventos.set(evento.eventoId, evento);
  }

  async atualizarStatus(pedidoId: string, status: string): Promise<void> {
    const pedido = this.pedidos.get(pedidoId);
    if (pedido) pedido.statusAtual = status;
  }
}

/** Persistência ainda não ligada (Etapa B): tudo falha de forma controlada. */
export class RepositorioIndisponivel implements PedidoRepository {
  private falhar(): never {
    throw new Error('persistencia indisponivel');
  }
  async criarPedido(): Promise<{ pedidoId: string }> {
    return this.falhar();
  }
  async salvarPreferencia(): Promise<void> {
    return this.falhar();
  }
  async marcarTentativaFalha(): Promise<void> {
    return this.falhar();
  }
  async buscarPorId(): Promise<PedidoResumo | null> {
    return this.falhar();
  }
  async eventoWebhookJaRegistrado(): Promise<boolean> {
    return this.falhar();
  }
  async registrarEventoWebhook(): Promise<void> {
    return this.falhar();
  }
  async atualizarStatus(): Promise<void> {
    return this.falhar();
  }
}
