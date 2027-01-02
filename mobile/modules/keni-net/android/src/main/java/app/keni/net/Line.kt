package app.keni.net

import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.locks.ReentrantLock
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import kotlin.concurrent.withLock

private const val CONNECT = 20_000
private const val HANDSHAKE = 20_000

/** So often a reader without encryption lets somebody else have a turn. */
private const val TURN = 200

/** One connection to a server. Everything in here blocks, so it never runs where the app is drawn. */
class Line(private var socket: Socket) {
  @Volatile private var input: InputStream = socket.getInputStream()

  @Volatile private var output: OutputStream = socket.getOutputStream()

  @Volatile private var closed = false
  private val buffer = ByteArray(32 * 1024)

  // Fair, so the one who wants to encrypt comes next after a reader who found nothing.
  private val reading = ReentrantLock(true)
  private val writing = ReentrantLock()

  init {
    if (socket !is SSLSocket) socket.soTimeout = TURN
  }

  /** What comes next, or null when nothing will. */
  fun read(): ByteArray? {
    while (!closed) {
      try {
        return reading.withLock {
          val count = input.read(buffer)
          if (count < 0) null else buffer.copyOf(count)
        }
      } catch (error: SocketTimeoutException) {
        // Nothing yet. If somebody encrypts the line now, the next look is at what comes after that.
      } catch (error: Exception) {
        if (closed) return null
        throw error
      }
    }
    return null
  }

  fun write(data: ByteArray) = writing.withLock {
    output.write(data)
    output.flush()
  }

  /** Encrypts the rest of it. Whoever reads meanwhile waits and then gets what came encrypted. */
  fun secure(host: String) = reading.withLock {
    writing.withLock {
      val safe = encrypt(socket, host)
      socket = safe
      input = safe.inputStream
      output = safe.outputStream
    }
  }

  fun close() {
    closed = true
    try {
      socket.close()
    } catch (_: Exception) {
    }
  }

  companion object {
    fun open(host: String, port: Int, secure: Boolean): Line {
      var last: Exception? = null
      for (address in InetAddress.getAllByName(host)) {
        val plain = Socket()
        try {
          plain.connect(InetSocketAddress(address, port), CONNECT)
          plain.tcpNoDelay = true
          plain.keepAlive = true
          return Line(if (secure) encrypt(plain, host) else plain)
        } catch (error: Exception) {
          last = error
          plain.close()
        }
      }
      throw last ?: java.net.UnknownHostException(host)
    }

    /** Only goes on when the phone trusts the certificate and the name on it is the right one. */
    private fun encrypt(plain: Socket, host: String): SSLSocket {
      val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
      val safe = factory.createSocket(plain, host, plain.port, true) as SSLSocket
      safe.sslParameters = safe.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
      safe.enabledProtocols =
        safe.supportedProtocols.filter { it == "TLSv1.2" || it == "TLSv1.3" }.toTypedArray()
      safe.soTimeout = HANDSHAKE
      safe.startHandshake()
      safe.soTimeout = 0
      return safe
    }
  }
}
