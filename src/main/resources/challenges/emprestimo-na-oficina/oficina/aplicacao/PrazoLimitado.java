package br.com.eyecode.challenge.oficina.aplicacao;

public final class PrazoLimitado implements RegraDePrazo {
    public PrazoLimitado(int limite) {
    }

    @Override
    public boolean permite(int dias) {
        return false;
    }
}
