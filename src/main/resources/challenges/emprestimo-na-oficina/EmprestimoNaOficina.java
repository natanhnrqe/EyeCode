package br.com.eyecode.challenge;

import br.com.eyecode.challenge.oficina.adaptadores.RegistroEmMemoria;
import br.com.eyecode.challenge.oficina.aplicacao.PrazoLimitado;
import br.com.eyecode.challenge.oficina.aplicacao.SolicitarEmprestimo;
import br.com.eyecode.challenge.oficina.dominio.Ferramenta;

public class EmprestimoNaOficina {
    public static void main(String[] args) {
        var ferramenta = new Ferramenta("LIMA");
        var registro = new RegistroEmMemoria();
        var caso = new SolicitarEmprestimo(new PrazoLimitado(7), registro);
        System.out.println("Empréstimo: " + caso.executar(ferramenta, 3));
        System.out.println("Registros: " + registro.total());
    }
}
