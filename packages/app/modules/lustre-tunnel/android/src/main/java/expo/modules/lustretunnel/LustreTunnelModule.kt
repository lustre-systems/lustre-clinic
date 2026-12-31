package expo.modules.lustretunnel

import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class InvitationRecord : Record {
  @Field var key: String = ""
  @Field var hostname: String = ""
  @Field var controlUrl: String = ""
}

class LustreTunnelModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LustreTunnel")

    Function("status") {
      mapOf(
        "nodeId" to Tunnel.nodeId,
        "enabled" to Tunnel.enabled,
        "carriesTraffic" to Tunnel.carriesTraffic(),
        "tailscaleApp" to Tunnel.hasTailscaleApp(),
        "rolledBack" to Tunnel.rolledBack,
      )
    }

    Function("stepAside") { Tunnel.stepAside() }

    Function("takeFallbacks") { Tunnel.takeFallbacks() }

    Function("rollbackHeard") { Tunnel.rollbackHeard() }

    AsyncFunction("join") Coroutine { invitation: InvitationRecord ->
      withContext(Dispatchers.IO) {
        Tunnel.join(invitation.key, invitation.hostname, invitation.controlUrl)
      }
    }

    AsyncFunction("reaches") Coroutine { url: String, timeoutMs: Int ->
      withContext(Dispatchers.IO) { Tunnel.reaches(url, timeoutMs) }
    }

    AsyncFunction("reachesDirectly") Coroutine { url: String, timeoutMs: Int ->
      withContext(Dispatchers.IO) { Tunnel.reachesDirectly(url, timeoutMs) }
    }

    AsyncFunction("rollBack") Coroutine { reason: String ->
      withContext(Dispatchers.IO) { Tunnel.rollBack(reason) }
    }

    AsyncFunction("setEnabled") Coroutine { on: Boolean ->
      withContext(Dispatchers.IO) { Tunnel.setEnabled(on) }
    }

    AsyncFunction("leave") Coroutine { ->
      withContext(Dispatchers.IO) { Tunnel.leave() }
    }

    AsyncFunction("rest") Coroutine { ->
      withContext(Dispatchers.IO) { Tunnel.rest() }
    }

    AsyncFunction("wake") Coroutine { ->
      withContext(Dispatchers.IO) { Tunnel.wake() }
    }
  }
}
