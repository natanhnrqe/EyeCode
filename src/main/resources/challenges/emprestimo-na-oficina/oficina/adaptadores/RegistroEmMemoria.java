package br.com.eyecode.challenge.oficina.adaptadores;

import br.com.eyecode.challenge.oficina.aplicacao.RegistroEmprestimos;

public final class RegistroEmMemoria implements RegistroEmprestimos {
    @Override
    public void registrar(String codigo, int dias) {
    }

    public int total() {
        return 0;
    }

    public String ultimoCodigo() {
        return "";
    }

    public int ultimosDias() {
        return 0;
    }
}
