plugins {
    alias(libs.plugins.paperPlugin)
}

group = "net.okocraft.moreflags"
version = "1.0.0"

repositories {
    mavenCentral()
    maven("https://maven.enginehub.org/repo/")
}

paperPlugin {
    paper(libs.platform.paper)
    jarName = "MoreFlags-${project.version}"
}

tests {
    junit(libs.junit.bom)
    mockito(libs.mockito)
}

dependencies {
    compileOnly(libs.worldguard.bukkit) {
        exclude("com.google.guava", "guava")
        exclude("com.google.code.gson", "gson")
        exclude("it.unimi.dsi", "fastutil")
    }

    testImplementation(libs.junit.jupiter)
    testImplementation(libs.worldguard.bukkit) {
        exclude("com.google.guava", "guava")
        exclude("com.google.code.gson", "gson")
        exclude("it.unimi.dsi", "fastutil")
    }
}

tasks.shadowJar {
    manifest {
        attributes("paperweight-mappings-namespace" to "mojang")
    }
}
