package app.fluengo.device

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged

private fun NetworkCapabilities?.usable() =
    this != null && hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
        hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

private fun Context.connectivity() = getSystemService(ConnectivityManager::class.java)

fun Context.isOnline(): Boolean = connectivity().let { it.getNetworkCapabilities(it.activeNetwork).usable() }

/** A rede padrão do aparelho, enquanto alguém observa. */
fun Context.onlineFlow(): Flow<Boolean> = callbackFlow {
    val manager = connectivity()
    val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            trySend(capabilities.usable())
        }

        override fun onLost(network: Network) {
            trySend(false)
        }
    }
    trySend(isOnline())
    manager.registerDefaultNetworkCallback(callback)
    awaitClose { manager.unregisterNetworkCallback(callback) }
}.distinctUntilChanged()
