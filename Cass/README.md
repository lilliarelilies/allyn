# Cass para Allyn

O serviço executa até três campanhas por instância, com uma única sessão de voz ativa por vez. O painel detecta a configuração pelo Supabase. Sem configuração, mantém a conexão da V4. O serviço usa apenas conexões de saída para o Discord e o Supabase.

## Publicação

1. A migração cloud.sql já foi aplicada no projeto Allyn. Para outro projeto, ajuste a URL em remote.js. A função cass_panel exige a sessão da conta e da mestre responsável pela campanha.
2. Use um serviço persistente com diretório raiz /Cass, Dockerfile, uma réplica, sem suspensão e sem domínio público. Evite sobrepor réplicas em atualizações. O provedor precisa permitir voz do Discord via UDP.
3. Nas variáveis privadas do provedor, configure TOKEN (bot do Discord), GUILD_ID (servidor), SUPABASE_KEY (chave pública anon do site) e CASS_KEY (32 bytes aleatórios em hexadecimal exclusivos desta campanha). As campanhas Allyn teste 1 e Teste usam respectivamente CASS_TEST_KEY e CASS_EXTRA_KEY. Cada uma usa chave e hash próprios. MASTER_ID é opcional e serve apenas para recuperar a presença em caso de perda do cache. A conta também precisa do cargo Mestre. Nunca use service_role. Não coloque o token no GitHub ou no navegador do jogador.
4. Confira a permissão da campanha e do mestre em private.cass_access. Cadastre em private.cass_workers o UUID da campanha em campaign e o SHA-256 dos caracteres UTF-8 da CASS_KEY em secret_hash (bytea). Guarde apenas o hash no cadastro. Mantenha a linha em trocas de chave para preservar o histórico.
5. Desligue o processo local antes de conectar a instância ao Discord. Reabra a Área do Mestre. Antes da sessão, cada jogador pode usar /cass-voz no Discord para escolher sua campanha ou Todas as campanhas atuais e autorizar a própria voz uma única vez. A resposta é privada. Entre na chamada com o cargo Mestre e inicie a captura pelo painel da campanha. Use um cargo único chamado Mestre no servidor. Também são reconhecidos nomes como Mestres, Mestra e Mestre de RPG. Para um cargo personalizado ou duplicado, defina MASTER_ROLE_ID no provedor com o ID do cargo correto. Se houver mestres em várias chamadas, selecione o canal no painel. O bot verifica o cargo antes de entrar. O Cass publica apenas um aviso informativo na abertura, sem botões. As autorizações já salvas no Supabase continuam válidas nas campanhas escolhidas, sem extensão automática a outras mesas. As autorizações da V4 não são importadas. Vincule a ficha ao jogador autorizado. Valide um ponto, o áudio, a transcrição, o encerramento e a reprodução em outro dispositivo.

## Operação

O buffer de até 30 segundos fica na memória. Só há confirmação do registro após o Supabase salvar o áudio do trecho. Cada WAV ocupa cerca de 960 kB. Monitore o espaço e os custos. Os registros ficam guardados até exclusão administrativa. O serviço retoma transcrições pendentes após reiniciar. Reinicie a captura pelo painel se a conexão de voz cair. Revogar a própria voz com /cass-voz, inclusive antes de iniciar a sessão, impede novas capturas e descarta trechos ainda em preparação. O histórico anterior permanece.

O site consulta o histórico sem depender do bot. Aplique Mestre/limpar_historico_acoes.sql no banco do Allyn para habilitar a limpeza por ficha. Essa operação exige a sessão da pessoa responsável pela campanha e preserva os pontos e as gravações. A pasta registros da V4 continua local. Preserve uma cópia privada. Não envie os arquivos ao repositório.

## Transcrição com pouca memória

O contêiner usa whisper.cpp 1.8.2, Whisper Base multilíngue Q5_1 e Silero VAD. A compilação limita também o detector de voz a uma thread para evitar disputa de CPU em instâncias pequenas. Os arquivos são verificados por SHA-256 durante a construção. O serviço lê PCM mono de 16 kHz em WAV pela entrada padrão e processa um trecho por vez. O áudio salvo no Supabase continua disponível se o reconhecimento falhar.

Para executar os testes fora do contêiner, defina WHISPER_BIN com o caminho absoluto de whisper-cli e WHISPER_DIR com a pasta dos dois modelos. Execute npm ci e npm test. O teste do detector é ignorado se o executável estiver ausente. O contêiner não usa Python.

## Rolagem de dados no Discord

Use `/rolar dados:1d20+3` (ou `d20`, `2d6-1`, `1d100`). O campo opcional `motivo` registra a ação/perícia. Resultados públicos na conversa, sem iniciar gravações nem alterar pontos ou fichas. Com mais de um dado, o Cass mostra os lançamentos individuais e a soma com o modificador aplicado uma vez; o resultado individual com o modificador também é exibido quando houver modificador.

No servidor configurado, o bot procura o canal de dados existente. Se não existir, cria o canal em Crônicas de Allyn apenas quando a categoria puder ser identificada sem ambiguidade e o bot já tiver permissão de Gerenciar canais nela. Não altera os canais ou permissões existentes. Se não puder criar, o comando funciona nos canais de texto onde comandos de aplicação estejam permitidos.

A trilha sonora continua fora do bot; não há reprodução, entrada ou mudança de conexão de voz por causa de rolagem de dados.

Para repetir um teste sem somar os resultados, use `3#d20` (três d20 separados), `3#d20+3` (modificador em cada teste) ou `2#2d6+1` (dois testes de 2d6+1). Todos os dados inteiros de d2 a d1000 são aceitos, incluindo `d%` como d100. Limite de 20 testes independentes e 100 dados no total em uma repetição.

## Carta de acolhimento e guia

O Cass envia a carta de Salem em **#acolhimento** apenas para novas entradas humanas no servidor configurado. Não reenvia a carta para membros atuais. Quando o aplicativo já tem Server Members Intent, acompanha a entrada diretamente. Sem essa opção, depende dos avisos de entrada do Discord no canal de sistema visível ao bot. Não pede o conteúdo das mensagens.

O guia de comandos é publicado uma vez, sem notificação, em **#informações**. Para conferir se o guia já existe, o Cass precisa de acesso ao histórico desse canal. Se os nomes forem ambíguos ou não houver acesso, não escolhe outro destino. Os nomes estilizados são reconhecidos. Permita anexos para exibir as duas gravuras douradas.

Use `/guia` para consultar os comandos em particular. Em `pagina`, escolha **Carta de acolhimento** para ver a sua carta sem sair e entrar no servidor.
