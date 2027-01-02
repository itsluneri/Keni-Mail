package app.keni.net

import android.content.Intent
import android.content.pm.PackageManager
import android.net.DnsResolver
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.provider.Settings
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.ConnectException
import java.net.InetAddress
import java.net.NoRouteToHostException
import java.net.ServerSocket
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.security.cert.CertificateException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLException
import javax.net.ssl.SSLPeerUnverifiedException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

/** Connections for the mail engine, which doesn’t know that it runs on a phone. */
@OptIn(ExperimentalCoroutinesApi::class)
class NetModule : Module() {
  private val lines = ConcurrentHashMap<Int, Line>()
  private val doors = ConcurrentHashMap<Int, ServerSocket>()
  private val last = AtomicInteger()

  // Every open connection has somebody who waits for what comes next.
  private val waiting = Dispatchers.IO.limitedParallelism(128)

  private fun keep(line: Line): Int {
    val id = last.incrementAndGet()
    lines[id] = line
    return id
  }

  private fun line(id: Int) = lines[id] ?: throw CodedException("ECONNRESET", "This connection is closed.", null)

  private fun here() = appContext.reactContext ?: throw CodedException("ENOENT", "The app isn’t there.", null)

  private suspend fun <T> away(run: () -> T): T = withContext(waiting) {
    try {
      run()
    } catch (error: Exception) {
      throw named(error)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("KeniNet")

    AsyncFunction("open") Coroutine { host: String, port: Int, secure: Boolean ->
      return@Coroutine away { keep(Line.open(host, port, secure)) }
    }
    AsyncFunction("secure") Coroutine { id: Int, host: String ->
      away { line(id).secure(host) }
    }
    AsyncFunction("read") Coroutine { id: Int ->
      return@Coroutine away { lines[id]?.read() }
    }
    AsyncFunction("write") Coroutine { id: Int, data: ByteArray ->
      away { line(id).write(data) }
    }
    AsyncFunction("close") Coroutine { id: Int ->
      away {
        lines.remove(id)?.close()
        doors.remove(id)?.close()
      }
    }

    // Only this phone itself can come in here.
    AsyncFunction("listen") Coroutine { port: Int ->
      return@Coroutine away {
        val door = ServerSocket(port, 8, InetAddress.getByName("127.0.0.1"))
        val id = last.incrementAndGet()
        doors[id] = door
        mapOf("id" to id, "port" to door.localPort)
      }
    }
    AsyncFunction("accept") Coroutine { id: Int ->
      return@Coroutine away {
        try {
          doors[id]?.accept()?.let { keep(Line(it)) }
        } catch (error: java.net.SocketException) {
          null
        }
      }
    }

    AsyncFunction("lookup") Coroutine { host: String ->
      return@Coroutine away { InetAddress.getAllByName(host).mapNotNull { it.hostAddress } }
    }
    AsyncFunction("records") Coroutine { host: String, type: Int ->
      return@Coroutine records(host, type)
    }

    // Which app opens mail links: this one, another one, or nobody yet and Android asks.
    AsyncFunction("mailApp") {
      val context = appContext.reactContext ?: return@AsyncFunction mapOf("who" to "ask", "name" to "", "id" to "")
      val all = context.packageManager
      val link = Intent(Intent.ACTION_VIEW, Uri.parse("mailto:")).addCategory(Intent.CATEGORY_DEFAULT)
      val now = all.resolveActivity(link, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo
      val some = all.queryIntentActivities(link, PackageManager.MATCH_DEFAULT_ONLY).map { it.activityInfo.packageName }
      when {
        // What asks is an app of its own, and not one of them.
        now == null || now.packageName !in some -> mapOf("who" to "ask", "name" to "", "id" to "")
        now.packageName == context.packageName -> mapOf("who" to "keni", "name" to "", "id" to "")
        else -> mapOf("who" to "other", "name" to now.loadLabel(all).toString(), "id" to now.packageName)
      }
    }
    AsyncFunction("aboutApp") { id: String ->
      val page = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", id, null))
      appContext.reactContext?.startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      Unit
    }

    AsyncFunction("appNow") { Updates.now(here()) }
    AsyncFunction("mayInstall") { Updates.may(here()) }
    AsyncFunction("askInstall") { Updates.ask(here()) }
    AsyncFunction("costs") { Updates.costs(here()) }
    AsyncFunction("wrongWith") Coroutine { path: String, sum: String, code: Double ->
      return@Coroutine away { Updates.wrong(here(), path, sum, code.toLong()) }
    }
    AsyncFunction("near") Coroutine { host: String, port: Int, path: String ->
      return@Coroutine away { Near.text(host, port, path) }
    }
    AsyncFunction("nearLoad") Coroutine { host: String, port: Int, path: String, to: String, size: Double ->
      away { Near.load(host, port, path, to, size.toLong()) }
    }
    AsyncFunction("install") Coroutine { path: String ->
      return@Coroutine withContext(Dispatchers.IO) { Updates.install(here(), path) }
    }

    OnDestroy {
      lines.values.forEach { it.close() }
      doors.values.forEach { it.close() }
      lines.clear()
      doors.clear()
    }
  }

  /** Asks the name server of the network the phone is in, and nobody else. */
  private suspend fun records(host: String, type: Int): ByteArray {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q)
      throw CodedException("ENODATA", "This Android can’t look that up.", null)
    return suspendCancellableCoroutine { waits ->
      val stop = CancellationSignal()
      waits.invokeOnCancellation { stop.cancel() }
      DnsResolver.getInstance().rawQuery(
        null,
        host,
        DnsResolver.CLASS_IN,
        type,
        DnsResolver.FLAG_EMPTY,
        { it.run() },
        stop,
        object : DnsResolver.Callback<ByteArray> {
          override fun onAnswer(answer: ByteArray, code: Int) {
            if (waits.isActive) waits.resume(answer)
          }

          override fun onError(error: DnsResolver.DnsException) {
            if (waits.isActive)
              waits.resumeWithException(CodedException("EAI_AGAIN", "The name server didn’t answer.", error))
          }
        },
      )
    }
  }
}

/** Gives it the name it has in Node, because that is what the engine looks at. */
private fun named(error: Exception): Exception {
  if (error is CodedException) return error
  val chain = generateSequence<Throwable>(error) { it.cause }.take(8).toList()
  val code = when {
    chain.any { it is SSLPeerUnverifiedException || it is CertificateException } -> "ERR_TLS_CERT"
    error is UnknownHostException -> "ENOTFOUND"
    error is SocketTimeoutException -> "ETIMEDOUT"
    error is NoRouteToHostException -> "EHOSTUNREACH"
    error is ConnectException ->
      if (error.message.orEmpty().contains("ENETUNREACH")) "ENETUNREACH" else "ECONNREFUSED"
    error is SSLException -> "EPROTO"
    else -> "ECONNRESET"
  }
  val says = if (code == "EPROTO") "SSL routines: ${error.message}" else error.message
  return CodedException(code, says, error)
}
