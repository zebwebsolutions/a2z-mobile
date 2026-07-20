import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Switch,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  Modal,
  TouchableOpacity,
} from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocalSearchParams, useFocusEffect, useRouter } from "expo-router";
import { api } from "@/src/services/api";
import * as ImagePicker from "expo-image-picker";
import { Picker } from "@react-native-picker/picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useScanStore } from "@/src/stores/scan.store";

interface Store {
  id: number;
  name: string;
}

interface Category {
  id: number;
  name: string;
  parent_id?: number;
}

interface Brand {
  id: number;
  name: string;
}

interface Specification {
  key: string;
  value: string;
}

interface GalleryImage {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

interface ProductFormProps {
  mode: "create" | "edit";
  initialData?: any;
  loading?: boolean;
  onSubmit: (formData: FormData) => Promise<void>;
  paddingTop?: number;
  scanReturnTo?: string;
}

// ---------------------------------------------------------------------------
// Simple in-memory cache so stores/categories/brands aren't re-fetched every
// time the form mounts (e.g. navigating create → back → create again).
// ---------------------------------------------------------------------------
type FormCache = {
  stores: Store[];
  categories: Category[];
  brands: Brand[];
} | null;

let formDataCache: FormCache = null;
const MAX_IMAGE_SIZE_BYTES = 4096 * 1024;

type CreateProductDraft = {
  storeId: string;
  parentCategoryId: string;
  categoryId: string;
  brandId: string;
  name: string;
  description: string;
  price: string;
  costPrice: string;
  stock: string;
  sku: string;
  barcode: string;
  mainImage: GalleryImage | null;
  galleryImages: GalleryImage[];
  specifications: Specification[];
  isUsed: boolean;
  conditionGrade: string;
  batteryHealth: string;
  imei: string;
  warrantyDays: string;
  boxAvailable: boolean;
  cableAvailable: boolean;
  chargerAvailable: boolean;
  headphonesAvailable: boolean;
};

let createProductDraft: CreateProductDraft | null = null;

export function clearCreateProductDraft() {
  createProductDraft = null;
}

export default function ProductForm({
  mode,
  initialData,
  loading = false,
  onSubmit,
  paddingTop = 0,
  scanReturnTo,
}: ProductFormProps) {
  const router = useRouter();

  // ---------------- FORM STATE ----------------
  const [storeId, setStoreId] = useState("");
  const [parentCategoryId, setParentCategoryId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [stock, setStock] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const barcodeInputRef = useRef<TextInput>(null);

  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ barcode?: string }>();
  const scannedBarcode = useScanStore((s) => s.barcode);
  const clearScannedBarcode = useScanStore((s) => s.clear);

  const [mainImage, setMainImage] = useState<GalleryImage | null>(null);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [specifications, setSpecifications] = useState<Specification[]>([]);

  // Used device
  const [isUsed, setIsUsed] = useState(false);
  const [conditionGrade, setConditionGrade] = useState("");
  const [batteryHealth, setBatteryHealth] = useState("");
  const [imei, setImei] = useState("");
  const [warrantyDays, setWarrantyDays] = useState("");
  const [boxAvailable, setBoxAvailable] = useState(false);
  const [cableAvailable, setCableAvailable] = useState(false);
  const [chargerAvailable, setChargerAvailable] = useState(false);
  const [headphonesAvailable, setHeadphonesAvailable] = useState(false);

  // Dropdowns
  const [stores, setStores] = useState<Store[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [showConditionModal, setShowConditionModal] = useState(false);
  const [showMainCategoryModal, setShowMainCategoryModal] = useState(false);
  const [showSubcategoryModal, setShowSubcategoryModal] = useState(false);
  const [showBrandModal, setShowBrandModal] = useState(false);
  const isIOS = Platform.OS === "ios";
  const placeholderTextColor = "#6b7280";

  const focusBarcodeInput = useCallback(() => {
    setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 250);
  }, []);
  const draftHydrated = useRef(false);

  const normalizeSpecifications = (raw: unknown): Specification[] => {
    if (!raw) return [];

    if (Array.isArray(raw)) {
      return raw
        .map((item: any) => ({
          key: String(item?.key ?? ""),
          value: String(item?.value ?? ""),
        }))
        .filter((item) => item.key || item.value);
    }

    if (typeof raw === "object") {
      return Object.entries(raw as Record<string, unknown>)
        .map(([key, value]) => ({
          key: String(key),
          value: value == null ? "" : String(value),
        }))
        .filter((item) => item.key || item.value);
    }

    return [];
  };

  // Track which product ID has been applied, so switching products always re-applies
  const appliedProductId = useRef<number | string | null>(null);

  // ---------------- INIT ----------------
  useEffect(() => {
    fetchData();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (params.barcode) {
        setBarcode(String(params.barcode));
        focusBarcodeInput();
      }
    }, [params.barcode, focusBarcodeInput]),
  );

  useEffect(() => {
    if (!scannedBarcode) return;
    setBarcode(String(scannedBarcode));
    clearScannedBarcode();
    focusBarcodeInput();
  }, [scannedBarcode, clearScannedBarcode, focusBarcodeInput]);

  useEffect(() => {
    if (mode !== "create") {
      draftHydrated.current = true;
      return;
    }

    if (createProductDraft) {
      setStoreId(createProductDraft.storeId);
      setParentCategoryId(createProductDraft.parentCategoryId);
      setCategoryId(createProductDraft.categoryId);
      setBrandId(createProductDraft.brandId);
      setName(createProductDraft.name);
      setDescription(createProductDraft.description);
      setPrice(createProductDraft.price);
      setCostPrice(createProductDraft.costPrice);
      setStock(createProductDraft.stock);
      setSku(createProductDraft.sku);
      setBarcode(createProductDraft.barcode);
      setMainImage(createProductDraft.mainImage);
      setGalleryImages(createProductDraft.galleryImages);
      setSpecifications(createProductDraft.specifications);
      setIsUsed(createProductDraft.isUsed);
      setConditionGrade(createProductDraft.conditionGrade);
      setBatteryHealth(createProductDraft.batteryHealth);
      setImei(createProductDraft.imei);
      setWarrantyDays(createProductDraft.warrantyDays);
      setBoxAvailable(createProductDraft.boxAvailable);
      setCableAvailable(createProductDraft.cableAvailable);
      setChargerAvailable(createProductDraft.chargerAvailable);
      setHeadphonesAvailable(createProductDraft.headphonesAvailable);
    }

    draftHydrated.current = true;
  }, [mode]);

  useEffect(() => {
    if (mode !== "create" || !draftHydrated.current) return;

    createProductDraft = {
      storeId,
      parentCategoryId,
      categoryId,
      brandId,
      name,
      description,
      price,
      costPrice,
      stock,
      sku,
      barcode,
      mainImage,
      galleryImages,
      specifications,
      isUsed,
      conditionGrade,
      batteryHealth,
      imei,
      warrantyDays,
      boxAvailable,
      cableAvailable,
      chargerAvailable,
      headphonesAvailable,
    };
  }, [
    mode,
    storeId,
    parentCategoryId,
    categoryId,
    brandId,
    name,
    description,
    price,
    costPrice,
    stock,
    sku,
    barcode,
    mainImage,
    galleryImages,
    specifications,
    isUsed,
    conditionGrade,
    batteryHealth,
    imei,
    warrantyDays,
    boxAvailable,
    cableAvailable,
    chargerAvailable,
    headphonesAvailable,
  ]);

  // ---------------- Apply initialData after categories are loaded ----------------
  // Wait for dataLoading=false so subcategories populate correctly.
  // Track by product ID so navigating to a different product always re-applies.
  useEffect(() => {
    if (!initialData || dataLoading) return;

    // Skip if this exact product was already applied (prevents re-apply on unrelated re-renders)
    const productId = initialData.id ?? initialData.name ?? null;
    if (productId !== null && appliedProductId.current === productId) return;
    appliedProductId.current = productId;

    const baseUrl = api.defaults.baseURL?.replace("/api", "") || "";
    const toAbsoluteUrl = (path: string) =>
      path.startsWith("http") ? path : `${baseUrl}/storage/${path}`;

    setStoreId(String(initialData.store_id ?? ""));
    setParentCategoryId(String(initialData.parent_category_id ?? ""));
    setCategoryId(String(initialData.category_id ?? ""));
    setBrandId(String(initialData.brand_id ?? ""));
    setName(initialData.name ?? "");
    setDescription(initialData.description ?? "");
    setPrice(String(initialData.price ?? ""));
    setCostPrice(String(initialData.cost_price ?? ""));
    setStock(String(initialData.stock ?? ""));
    setSku(initialData.sku ?? "");
    setBarcode(initialData.barcode ?? "");

    if (initialData.image) {
      setMainImage({
        uri: toAbsoluteUrl(initialData.image),
        name: "image",
        type: "image/jpeg",
      });
    }
    if (initialData.gallery && Array.isArray(initialData.gallery)) {
      setGalleryImages(
        initialData.gallery.map((url: string, i: number) => ({
          uri: toAbsoluteUrl(url),
          name: `existing-gallery-${i}.jpg`,
          type: "image/jpeg",
        })),
      );
    }

    const usedFlag = initialData.is_used == 1 || initialData.is_used === true;
    setIsUsed(usedFlag);

    const usedDetails =
      initialData.used_device_details ??
      initialData.usedDeviceDetails ??
      initialData.used_device_detail ??
      initialData.usedDeviceDetail;

    setConditionGrade(
      usedDetails?.device_condition ?? initialData.condition_grade ?? "",
    );
    setBatteryHealth(
      String(usedDetails?.battery_health ?? initialData.battery_health ?? ""),
    );
    setImei(usedDetails?.imei ?? initialData.imei ?? "");
    setWarrantyDays(
      String(usedDetails?.warranty_days ?? initialData.warranty_days ?? ""),
    );
    setBoxAvailable(
      usedDetails?.box_available ??
        (initialData.box_available == 1 || initialData.box_available === true),
    );
    setCableAvailable(
      usedDetails?.cable_available ??
        (initialData.cable_available == 1 || initialData.cable_available === true),
    );
    setChargerAvailable(
      usedDetails?.charger_available ??
        (initialData.charger_available == 1 ||
          initialData.charger_available === true),
    );
    setHeadphonesAvailable(
      usedDetails?.headphones_available ??
        (initialData.headphones_available == 1 ||
          initialData.headphones_available === true),
    );

    const hydratedSpecs = normalizeSpecifications(
      initialData.specifications ?? initialData.specs,
    );
    if (hydratedSpecs.length > 0) {
      setSpecifications(hydratedSpecs);
    }
  // FIX: added `dataLoading` and `categories` as dependencies so this only
  // fires once the dropdown data is actually ready.
  }, [initialData, dataLoading]);

  // Derive subcategories from selected parent (runs after categories are loaded)
  useEffect(() => {
    if (parentCategoryId) {
      setSubcategories(
        categories.filter((c) => c.parent_id === Number(parentCategoryId)),
      );
    } else {
      setSubcategories([]);
    }
  }, [parentCategoryId, categories]);

  // ---------------- DATA (with cache) ----------------
  const fetchData = async () => {
    // Use cached data if available to avoid redundant network calls
    if (formDataCache) {
      setStores(formDataCache.stores);
      setCategories(formDataCache.categories);
      setBrands(formDataCache.brands);
      setDataLoading(false);
      return;
    }

    try {
      const [storesRes, categoriesRes, brandsRes] = await Promise.all([
        api.get("/stores"),
        api.get("/categories"),
        api.get("/brands"),
      ]);

      const loadedStores = storesRes.data.data || storesRes.data;
      const loadedCategories = categoriesRes.data.data || categoriesRes.data;
      const loadedBrands = brandsRes.data.data || brandsRes.data;

      // Populate cache
      formDataCache = {
        stores: loadedStores,
        categories: loadedCategories,
        brands: loadedBrands,
      };

      setStores(loadedStores);
      setCategories(loadedCategories);
      setBrands(loadedBrands);
    } catch {
      Alert.alert("Error", "Failed to load form data");
    } finally {
      setDataLoading(false);
    }
  };

  // ---------------- IMAGE PICKERS ----------------
  const setMainImageFromAsset = (asset: ImagePicker.ImagePickerAsset) => {
    setMainImage({
      uri: asset.uri,
      name: asset.fileName ?? `main-${Date.now()}.jpg`,
      type: "image/jpeg",
      size: asset.fileSize,
    });
  };

  const pickMainImageFromLibrary = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.6,
    });

    if (!res.canceled) {
      setMainImageFromAsset(res.assets[0]);
    }
  };

  const pickMainImageFromCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission required", "Camera permission is required to take a photo.");
      return;
    }

    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.6,
      cameraType: ImagePicker.CameraType.back,
    });

    if (!res.canceled) {
      setMainImageFromAsset(res.assets[0]);
    }
  };

  const pickMainImage = () => {
    Alert.alert("Main Image", "Choose image source", [
      { text: "Take Photo", onPress: pickMainImageFromCamera },
      { text: "Choose from Gallery", onPress: pickMainImageFromLibrary },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const pickGalleryImages = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 0.6,
    });

    if (!res.canceled) {
      setGalleryImages((prev) => [
        ...prev,
        ...res.assets.map((a, i) => ({
          uri: a.uri,
          name: a.fileName ?? `gallery-${Date.now()}-${i}.jpg`,
          type: "image/jpeg",
          size: a.fileSize,
        })),
      ]);
    }
  };

  const removeGalleryImage = (index: number) => {
    setGalleryImages((prev) => prev.filter((_, i) => i !== index));
  };

  // ---------------- SPECIFICATIONS ----------------
  const addSpecification = () => {
    setSpecifications((prev) => [...prev, { key: "", value: "" }]);
  };

  const updateSpecification = (
    index: number,
    field: "key" | "value",
    value: string,
  ) => {
    setSpecifications((prev) => {
      const updated = [...prev];
      updated[index][field] = value;
      return updated;
    });
  };

  const removeSpecification = (index: number) => {
    setSpecifications((prev) => prev.filter((_, i) => i !== index));
  };

  // ---------------- SUBMIT ----------------
  const submit = async () => {
    if (!storeId || !name || !price || !stock) {
      Alert.alert("Error", "Please fill required fields");
      return;
    }

    if (isUsed && !conditionGrade) {
      Alert.alert("Missing info", "Please select a condition grade for used device.");
      return;
    }

    if (mainImage?.size && mainImage.size > MAX_IMAGE_SIZE_BYTES) {
      Alert.alert("Image too large", "Main image must be 4MB or less.");
      return;
    }

    const largeGalleryImage = galleryImages.find(
      (img) => img.size && img.size > MAX_IMAGE_SIZE_BYTES,
    );
    if (largeGalleryImage) {
      Alert.alert("Image too large", "Each gallery image must be 4MB or less.");
      return;
    }

    const fd = new FormData();

    fd.append("store_id", storeId);
    fd.append("name", name);
    fd.append("description", description);
    fd.append("price", price);
    if (costPrice) fd.append("cost_price", costPrice);
    fd.append("stock", stock);
    fd.append("is_used", isUsed ? "1" : "0");

    if (sku) fd.append("sku", sku);
    if (barcode) fd.append("barcode", barcode);
    if (parentCategoryId) fd.append("parent_category_id", parentCategoryId);
    if (categoryId) fd.append("category_id", categoryId);
    if (brandId) fd.append("brand_id", brandId);

    if (isUsed) {
      fd.append("used_device_details[device_condition]", conditionGrade);
      fd.append("used_device_details[battery_health]", batteryHealth);
      fd.append("used_device_details[imei]", imei);
      fd.append("used_device_details[warranty_days]", warrantyDays);
      fd.append("used_device_details[box_available]", boxAvailable ? "1" : "0");
      fd.append("used_device_details[cable_available]", cableAvailable ? "1" : "0");
      fd.append("used_device_details[charger_available]", chargerAvailable ? "1" : "0");
      fd.append("used_device_details[headphones_available]", headphonesAvailable ? "1" : "0");
    }

    if (mainImage) {
      fd.append("image", mainImage as any);
    }

    galleryImages.forEach((img) => {
      fd.append("gallery[]", img as any);
    });

    specifications.forEach((s) => {
      if (s.key && s.value) {
        fd.append("specs_keys[]", s.key);
        fd.append("specs_values[]", s.value);
      }
    });

    await onSubmit(fd);
  };

  // ---------------- RENDER ----------------
  if (dataLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const selectedStore = stores.find((store) => String(store.id) === storeId);
  const parentCategories = categories.filter((cat) => !cat.parent_id);
  const selectedParentCategory = parentCategories.find(
    (cat) => String(cat.id) === parentCategoryId,
  );
  const selectedSubcategory = subcategories.find(
    (cat) => String(cat.id) === categoryId,
  );
  const selectedBrand = brands.find((brand) => String(brand.id) === brandId);
  const conditionOptions = [
    { label: "A+", value: "A+" },
    { label: "A", value: "A" },
    { label: "B", value: "B" },
    { label: "C", value: "C" },
  ];
  const selectedConditionLabel =
    conditionOptions.find((option) => option.value === conditionGrade)?.label ||
    conditionGrade ||
    "";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={insets.top + 20}
    >
      <ScrollView
        style={[styles.scrollContent, { paddingTop: paddingTop + 4 }]}
        contentContainerStyle={{ paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={18} color="#111" />
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        <Text style={styles.title}>
          {mode === "create" ? "Add Product" : "Edit Product"}
        </Text>

        {/* STORE */}
        <View style={styles.field}>
          <Text style={styles.label}>Store *</Text>
          {isIOS ? (
            <>
              <Pressable
                style={styles.iosDropdownButton}
                onPress={() => setShowStoreModal(true)}
              >
                <Text style={[styles.iosDropdownText, !storeId && styles.pickerPlaceholder]}>
                  {selectedStore?.name || "Select Store"}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </Pressable>
              <Modal
                visible={showStoreModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowStoreModal(false)}
              >
                <Pressable
                  style={styles.modalOverlay}
                  onPress={() => setShowStoreModal(false)}
                >
                  <View style={styles.dropdownModal}>
                    <Text style={styles.dropdownTitle}>Select Store</Text>
                    <ScrollView>
                      {stores.map((store) => (
                        <TouchableOpacity
                          key={store.id}
                          style={[
                            styles.dropdownItem,
                            String(store.id) === storeId && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setStoreId(String(store.id));
                            setShowStoreModal(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              String(store.id) === storeId && styles.dropdownItemTextSelected,
                            ]}
                          >
                            {store.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </Pressable>
              </Modal>
            </>
          ) : (
            <View style={styles.pickerWrapper}>
              <Picker
                selectedValue={storeId}
                onValueChange={setStoreId}
                style={[styles.picker, !storeId && styles.pickerPlaceholder]}
                itemStyle={styles.pickerItem}
              >
                <Picker.Item label="Select Store" value="" />
                {stores.map((store) => (
                  <Picker.Item
                    key={store.id}
                    label={store.name}
                    value={String(store.id)}
                  />
                ))}
              </Picker>
              <View pointerEvents="none" style={styles.pickerIcon}>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </View>
            </View>
          )}
        </View>

        {/* USED DEVICE TOGGLE */}
        <View style={styles.switchRow}>
          <Text style={styles.label}>Used Device</Text>
          <Switch value={isUsed} onValueChange={setIsUsed} />
        </View>

        {isUsed && (
          <View style={styles.usedCard}>
            <Text style={styles.usedTitle}>Used Device Details</Text>

            {/* Condition */}
            <View style={styles.field}>
              <Text style={styles.label}>Condition</Text>
              {isIOS ? (
                <>
                  <Pressable
                    style={styles.iosDropdownButton}
                    onPress={() => setShowConditionModal(true)}
                  >
                    <Text
                      style={[
                        styles.iosDropdownText,
                        !conditionGrade && styles.pickerPlaceholder,
                      ]}
                    >
                      {selectedConditionLabel || "Select condition grade"}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color="#6b7280" />
                  </Pressable>
                  <Modal
                    visible={showConditionModal}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setShowConditionModal(false)}
                  >
                    <Pressable
                      style={styles.modalOverlay}
                      onPress={() => setShowConditionModal(false)}
                    >
                      <View style={styles.dropdownModal}>
                        <Text style={styles.dropdownTitle}>Select Condition Grade</Text>
                        {conditionOptions.map((option) => (
                          <TouchableOpacity
                            key={option.value}
                            style={[
                              styles.dropdownItem,
                              conditionGrade === option.value && styles.dropdownItemSelected,
                            ]}
                            onPress={() => {
                              setConditionGrade(option.value);
                              setShowConditionModal(false);
                            }}
                          >
                            <Text
                              style={[
                                styles.dropdownItemText,
                                conditionGrade === option.value &&
                                  styles.dropdownItemTextSelected,
                              ]}
                            >
                              {option.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </Pressable>
                  </Modal>
                </>
              ) : (
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={conditionGrade}
                    onValueChange={setConditionGrade}
                    style={[styles.picker, !conditionGrade && styles.pickerPlaceholder]}
                    itemStyle={styles.pickerItem}
                  >
                    <Picker.Item label="Select condition grade" value="" />
                    {conditionOptions.map((option) => (
                      <Picker.Item
                        key={option.value}
                        label={option.label}
                        value={option.value}
                      />
                    ))}
                  </Picker>
                  <View pointerEvents="none" style={styles.pickerIcon}>
                    <Ionicons name="chevron-down" size={18} color="#6b7280" />
                  </View>
                </View>
              )}
            </View>

            {/* Battery Health */}
            <TextInput
              style={styles.input}
              placeholderTextColor={placeholderTextColor}
              placeholder="Battery Health (%)"
              keyboardType="number-pad"
              value={batteryHealth}
              onChangeText={setBatteryHealth}
            />

            {/* IMEI */}
            <TextInput
              style={styles.input}
              placeholderTextColor={placeholderTextColor}
              placeholder="IMEI"
              maxLength={20}
              value={imei}
              onChangeText={setImei}
            />

            {/* Warranty */}
            <TextInput
              style={styles.input}
              placeholderTextColor={placeholderTextColor}
              placeholder="Warranty (days)"
              keyboardType="number-pad"
              value={warrantyDays}
              onChangeText={setWarrantyDays}
            />

            {/* Accessories */}
            <Text style={styles.subTitle}>Included Accessories</Text>

            <View style={styles.accessoryRow}>
              <Text style={styles.accessoryLabel}>Box</Text>
              <Switch value={boxAvailable} onValueChange={setBoxAvailable} />
            </View>

            <View style={styles.accessoryRow}>
              <Text style={styles.accessoryLabel}>Charger</Text>
              <Switch
                value={chargerAvailable}
                onValueChange={setChargerAvailable}
              />
            </View>

            <View style={styles.accessoryRow}>
              <Text style={styles.accessoryLabel}>Cable</Text>
              <Switch value={cableAvailable} onValueChange={setCableAvailable} />
            </View>

            <View style={styles.accessoryRow}>
              <Text style={styles.accessoryLabel}>Headphones</Text>
              <Switch
                value={headphonesAvailable}
                onValueChange={setHeadphonesAvailable}
              />
            </View>
          </View>
        )}

        {/* MAIN CATEGORY */}
        <View style={styles.field}>
          <Text style={styles.label}>Main Category *</Text>
          {isIOS ? (
            <>
              <Pressable
                style={styles.iosDropdownButton}
                onPress={() => setShowMainCategoryModal(true)}
              >
                <Text style={[styles.iosDropdownText, !parentCategoryId && styles.pickerPlaceholder]}>
                  {selectedParentCategory?.name || "Select Main Category"}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </Pressable>
              <Modal
                visible={showMainCategoryModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowMainCategoryModal(false)}
              >
                <Pressable
                  style={styles.modalOverlay}
                  onPress={() => setShowMainCategoryModal(false)}
                >
                  <View style={styles.dropdownModal}>
                    <Text style={styles.dropdownTitle}>Select Main Category</Text>
                    <ScrollView>
                      {parentCategories.map((cat) => (
                        <TouchableOpacity
                          key={cat.id}
                          style={[
                            styles.dropdownItem,
                            String(cat.id) === parentCategoryId && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setParentCategoryId(String(cat.id));
                            setCategoryId("");
                            setShowMainCategoryModal(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              String(cat.id) === parentCategoryId && styles.dropdownItemTextSelected,
                            ]}
                          >
                            {cat.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </Pressable>
              </Modal>
            </>
          ) : (
            <View style={styles.pickerWrapper}>
              <Picker
                selectedValue={parentCategoryId}
                onValueChange={(val) => {
                  setParentCategoryId(val);
                  // Reset subcategory when parent changes
                  setCategoryId("");
                }}
                style={[styles.picker, !parentCategoryId && styles.pickerPlaceholder]}
                itemStyle={styles.pickerItem}
              >
                <Picker.Item label="Select Main Category" value="" />
                {parentCategories.map((cat) => (
                  <Picker.Item
                    key={cat.id}
                    label={cat.name}
                    value={String(cat.id)}
                  />
                ))}
              </Picker>
              <View pointerEvents="none" style={styles.pickerIcon}>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </View>
            </View>
          )}
        </View>

        {/* SUBCATEGORY */}
        <View style={styles.field}>
          <Text style={styles.label}>Subcategory</Text>
          {isIOS ? (
            <>
              <Pressable
                style={[
                  styles.iosDropdownButton,
                  subcategories.length === 0 && styles.iosDropdownDisabled,
                ]}
                onPress={() => setShowSubcategoryModal(true)}
                disabled={subcategories.length === 0}
              >
                <Text style={[styles.iosDropdownText, !categoryId && styles.pickerPlaceholder]}>
                  {selectedSubcategory?.name || "Select Subcategory"}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </Pressable>
              <Modal
                visible={showSubcategoryModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowSubcategoryModal(false)}
              >
                <Pressable
                  style={styles.modalOverlay}
                  onPress={() => setShowSubcategoryModal(false)}
                >
                  <View style={styles.dropdownModal}>
                    <Text style={styles.dropdownTitle}>Select Subcategory</Text>
                    <ScrollView>
                      {subcategories.map((sub) => (
                        <TouchableOpacity
                          key={sub.id}
                          style={[
                            styles.dropdownItem,
                            String(sub.id) === categoryId && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setCategoryId(String(sub.id));
                            setShowSubcategoryModal(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              String(sub.id) === categoryId && styles.dropdownItemTextSelected,
                            ]}
                          >
                            {sub.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </Pressable>
              </Modal>
            </>
          ) : (
            <View style={styles.pickerWrapper}>
              <Picker
                selectedValue={categoryId}
                onValueChange={setCategoryId}
                style={[styles.picker, !categoryId && styles.pickerPlaceholder]}
                itemStyle={styles.pickerItem}
                enabled={subcategories.length > 0}
              >
                <Picker.Item label="Select Subcategory" value="" />
                {subcategories.map((sub) => (
                  <Picker.Item
                    key={sub.id}
                    label={sub.name}
                    value={String(sub.id)}
                  />
                ))}
              </Picker>
              <View pointerEvents="none" style={styles.pickerIcon}>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </View>
            </View>
          )}
        </View>

        {/* BRAND */}
        <View style={styles.field}>
          <Text style={styles.label}>Brand</Text>
          {isIOS ? (
            <>
              <Pressable
                style={styles.iosDropdownButton}
                onPress={() => setShowBrandModal(true)}
              >
                <Text style={[styles.iosDropdownText, !brandId && styles.pickerPlaceholder]}>
                  {selectedBrand?.name || "Select Brand"}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </Pressable>
              <Modal
                visible={showBrandModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowBrandModal(false)}
              >
                <Pressable
                  style={styles.modalOverlay}
                  onPress={() => setShowBrandModal(false)}
                >
                  <View style={styles.dropdownModal}>
                    <Text style={styles.dropdownTitle}>Select Brand</Text>
                    <ScrollView>
                      {brands.map((brand) => (
                        <TouchableOpacity
                          key={brand.id}
                          style={[
                            styles.dropdownItem,
                            String(brand.id) === brandId && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setBrandId(String(brand.id));
                            setShowBrandModal(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              String(brand.id) === brandId && styles.dropdownItemTextSelected,
                            ]}
                          >
                            {brand.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                </Pressable>
              </Modal>
            </>
          ) : (
            <View style={styles.pickerWrapper}>
              <Picker
                selectedValue={brandId}
                onValueChange={setBrandId}
                style={[styles.picker, !brandId && styles.pickerPlaceholder]}
                itemStyle={styles.pickerItem}
              >
                <Picker.Item label="Select Brand" value="" />
                {brands.map((brand) => (
                  <Picker.Item
                    key={brand.id}
                    label={brand.name}
                    value={String(brand.id)}
                  />
                ))}
              </Picker>
              <View pointerEvents="none" style={styles.pickerIcon}>
                <Ionicons name="chevron-down" size={18} color="#6b7280" />
              </View>
            </View>
          )}
        </View>

        {/* PRODUCT NAME */}
        <TextInput
          style={styles.input}
          placeholderTextColor={placeholderTextColor}
          placeholder="Product Name *"
          value={name}
          onChangeText={setName}
        />

        {/* DESCRIPTION */}
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholderTextColor={placeholderTextColor}
          placeholder="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
        />

        {/* PRICE & STOCK */}
        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.label}>Price (KD) *</Text>
            <TextInput
              style={styles.input}
              placeholderTextColor={placeholderTextColor}
              placeholder="0.00"
              keyboardType="decimal-pad"
              value={price}
              onChangeText={setPrice}
            />
          </View>

          <View style={styles.halfField}>
            <Text style={styles.label}>Cost Price (KD)</Text>
            <TextInput
              style={styles.input}
              placeholderTextColor={placeholderTextColor}
              placeholder="0.00"
              keyboardType="decimal-pad"
              value={costPrice}
              onChangeText={setCostPrice}
            />
          </View>
        </View>

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.label}>Stock *</Text>
            <TextInput
              style={styles.input}
              placeholderTextColor={placeholderTextColor}
              placeholder="0"
              keyboardType="number-pad"
              value={stock}
              onChangeText={setStock}
            />
          </View>
        </View>

        {/* SKU */}
        <View style={styles.field}>
          <Text style={styles.label}>SKU</Text>
          <TextInput
            style={styles.input}
            placeholderTextColor={placeholderTextColor}
            placeholder="e.g., LSQ-WATCH-001"
            value={sku}
            onChangeText={setSku}
            autoCapitalize="characters"
          />
        </View>

        {/* BARCODE */}
        <View style={styles.field}>
          <Text style={styles.label}>Barcode</Text>
          <View style={styles.barcodeRow}>
            <TextInput
              ref={barcodeInputRef}
              style={styles.barcodeInput}
              placeholderTextColor={placeholderTextColor}
              placeholder="Enter or scan"
              value={barcode}
              onChangeText={setBarcode}
              autoCapitalize="characters"
            />
            <Pressable
              style={styles.scanBtn}
              onPress={() =>
                router.push({
                  pathname: "/modal",
                  params: { returnTo: scanReturnTo || "back" },
                })
              }
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons name="barcode-outline" size={18} color="#fff" />
                <Text style={styles.scanText}>Scan</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* MAIN IMAGE */}
        <View style={styles.field}>
          <Text style={styles.label}>Main Image</Text>
          {mainImage && (
            <Image
              source={{ uri: mainImage.uri }}
              style={styles.mainImagePreview}
            />
          )}
          <Pressable style={styles.imageBtn} onPress={pickMainImage}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="image-outline" size={18} color="#374151" />
              <Text style={styles.imageBtnText}>
                {mainImage ? "Change Image" : "Pick Image"}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* GALLERY */}
        <View style={styles.field}>
          <Text style={styles.label}>Gallery Images</Text>
          <Pressable style={styles.imageBtn} onPress={pickGalleryImages}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="image-outline" size={18} color="#374151" />
              <Text style={styles.imageBtnText}>Add Gallery Images</Text>
            </View>
          </Pressable>

          {galleryImages.length > 0 && (
            <View style={styles.galleryGrid}>
              {galleryImages.map((img, index) => (
                <View key={index} style={styles.galleryItem}>
                  <Image source={{ uri: img.uri }} style={styles.galleryImage} />
                  <Pressable
                    style={styles.removeBtn}
                    onPress={() => removeGalleryImage(index)}
                  >
                    <Text style={styles.removeBtnText}>×</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* SPECIFICATIONS */}
        <View style={styles.field}>
          <Text style={styles.sectionTitle}>Specifications</Text>
          {specifications.map((spec, index) => (
            <View key={index} style={styles.specRow}>
              <TextInput
                style={styles.specInput}
                placeholderTextColor={placeholderTextColor}
                placeholder="Spec name"
                value={spec.key}
                onChangeText={(val) => updateSpecification(index, "key", val)}
              />
              <TextInput
                style={styles.specInput}
                placeholderTextColor={placeholderTextColor}
                placeholder="Spec value"
                value={spec.value}
                onChangeText={(val) => updateSpecification(index, "value", val)}
              />
              <Pressable
                style={styles.removeSpecBtn}
                onPress={() => removeSpecification(index)}
              >
                <Text style={styles.removeBtnText}>×</Text>
              </Pressable>
            </View>
          ))}

          <Pressable style={styles.addSpecBtn} onPress={addSpecification}>
            <Text style={styles.addSpecText}>+ Add Specification</Text>
          </Pressable>
        </View>

        <Pressable
          style={[styles.submitBtn, loading && styles.disabled]}
          onPress={submit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>
              {mode === "create" ? "Save Product" : "Update Product"}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  scrollContent: {
    padding: 16,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 16,
    color: "#111",
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginBottom: 14,
  },
  backText: {
    marginLeft: 2,
    fontSize: 16,
    color: "#111",
    fontWeight: "600",
  },
  field: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
    color: "#374151",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#fff",
    marginBottom: 12,
  },
  textArea: {
    height: 120,
    paddingTop: 12,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#fff",
    position: "relative",
  },
  picker: {
    height: 50,
    color: "#111827",
    paddingRight: 36,
  },
  pickerPlaceholder: {
    color: "#9ca3af",
  },
  pickerItem: {
    color: "#111827",
    fontSize: 16,
  },
  pickerIcon: {
    position: "absolute",
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    ...Platform.select({
      android: {
        display: "none",
      },
    }),
  },
  iosDropdownButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: "#fff",
  },
  iosDropdownText: {
    fontSize: 16,
    color: "#111827",
  },
  iosDropdownDisabled: {
    opacity: 0.6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  dropdownModal: {
    width: "100%",
    maxHeight: "70%",
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
  },
  dropdownTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  dropdownItemSelected: {
    backgroundColor: "#eff6ff",
  },
  dropdownItemText: {
    fontSize: 16,
    color: "#111827",
  },
  dropdownItemTextSelected: {
    color: "#2563eb",
    fontWeight: "600",
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  halfField: {
    flex: 1,
  },
  barcodeRow: {
    flexDirection: "row",
    gap: 8,
  },
  barcodeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#fff",
  },
  scanBtn: {
    backgroundColor: "#111",
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
  },
  scanText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  imageBtn: {
    backgroundColor: "#f3f4f6",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderStyle: "dashed",
  },
  imageBtnText: {
    color: "#374151",
    fontWeight: "600",
    fontSize: 15,
  },
  mainImagePreview: {
    width: "100%",
    height: 200,
    borderRadius: 8,
    marginBottom: 12,
    resizeMode: "cover",
  },
  galleryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  galleryItem: {
    width: "48%",
    aspectRatio: 1,
    position: "relative",
  },
  galleryImage: {
    width: "100%",
    height: "100%",
    borderRadius: 8,
  },
  removeBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: "#ef4444",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  removeBtnText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
    color: "#111",
  },
  specRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
    alignItems: "center",
  },
  specInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: "#111827",
    backgroundColor: "#fff",
  },
  removeSpecBtn: {
    backgroundColor: "#ef4444",
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  addSpecBtn: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderStyle: "dashed",
    alignItems: "center",
    marginTop: 8,
  },
  addSpecText: {
    color: "#6b7280",
    fontSize: 14,
    fontWeight: "600",
  },
  submitBtn: {
    backgroundColor: "#111",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },
  submitText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.6,
  },
  usedCard: {
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  usedTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
    color: "#111",
  },
  subTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginTop: 8,
    marginBottom: 8,
  },
  accessoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  accessoryLabel: {
    fontSize: 14,
    color: "#374151",
  },
});
